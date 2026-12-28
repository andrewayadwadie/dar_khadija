# Sets up GlitchTip as the shop needs it (016): one account, one project whose key the API already knows, an email for every
# new kind of error, and two monitors that send one when a backup or the restore test stays away. Read by "manage.py shell"
# from scripts/data.sh, with its values in the environment. It can run again and then only corrects what is different.
import os
import uuid

from apps.alerts.constants import RecipientType
from apps.alerts.models import AlertRecipient, ProjectAlert
from apps.organizations_ext.models import Organization
from apps.projects.models import Project, ProjectKey
from apps.teams.models import Team
from apps.uptime.constants import MonitorType
from apps.uptime.models import Monitor
from apps.users.models import User

email = os.environ["ALERT_EMAIL"]
user = User.objects.filter(is_superuser=True).order_by("pk").first()
if user is None:
    user = User.objects.create_superuser(email, os.environ["GLITCHTIP_ADMIN_PASSWORD"])
elif user.email != email:
    user.email = email
    user.save()

shop, _ = Organization.objects.get_or_create(slug="dar-khadija", defaults={"name": "dar-khadija"})
member = shop.organization_users.filter(user=user).first() or shop.add_user(user)
team, _ = Team.objects.get_or_create(slug="shop", organization=shop)
team.members.add(member)

# The API reports to project 1 (app.compose.yml).
project = Project.objects.filter(organization=shop).order_by("pk").first()
if project is None:
    project = Project.objects.create(name="shop", organization=shop, scrub_ip_addresses=True)
team.projects.add(project)
if project.pk != 1:
    raise SystemExit(f"The project has the number {project.pk} and not 1.")

key = uuid.UUID(os.environ["GLITCHTIP_KEY"])
if not ProjectKey.objects.filter(project=project, public_key=key).exists():
    ProjectKey.objects.create(project=project, public_key=key, name="API")
# The one that GlitchTip made up itself is in nobody's settings.
ProjectKey.objects.filter(project=project).exclude(public_key=key).delete()

alert, _ = ProjectAlert.objects.get_or_create(
    project=project,
    name="Every new problem",
    defaults={"timespan_minutes": 1, "quantity": 1, "uptime": True},
)
AlertRecipient.objects.get_or_create(alert=alert, recipient_type=RecipientType.EMAIL)

# backup.sh calls both every hour, so two hours without a word are one that was missed.
for name, setting in (("Backup", "BACKUP_HEARTBEAT"), ("Restore test", "DRILL_HEARTBEAT")):
    Monitor.objects.update_or_create(
        organization=shop,
        name=name,
        defaults={
            "project": project,
            "monitor_type": MonitorType.HEARTBEAT,
            "endpoint_id": uuid.UUID(os.environ[setting]),
            "interval": 7200,
            "expected_status": None,
        },
    )
print("The error tracker is ready.")
