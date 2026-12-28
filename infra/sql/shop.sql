-- The shop's database and its two logins: dk_owner changes the tables (admin migrate), dk_app is the API's and can only
-- read and write what is in them. Run by sa through sqlcmd, which takes $(...) from its environment, so that no password
-- stands in a list of processes. It can run again at any time: it keeps the data and only sets the passwords once more.
-- After a restore that is needed, because a login belongs to the server and not to the database.
SET NOCOUNT ON;
IF DB_ID(N'$(SHOP_DATABASE)') IS NULL CREATE DATABASE [$(SHOP_DATABASE)];
GO
-- Without backups of the log it would grow until the disk is full. A full and hourly differential backups need none.
IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'$(SHOP_DATABASE)' AND recovery_model <> 3)
    ALTER DATABASE [$(SHOP_DATABASE)] SET RECOVERY SIMPLE;
-- EF Core sets this when it makes a database itself: whoever reads does not wait for whoever writes.
IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'$(SHOP_DATABASE)' AND is_read_committed_snapshot_on = 0)
    ALTER DATABASE [$(SHOP_DATABASE)] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
GO
IF SUSER_ID(N'dk_owner') IS NULL CREATE LOGIN dk_owner WITH PASSWORD = N'$(DK_OWNER_PASSWORD)';
ELSE ALTER LOGIN dk_owner WITH PASSWORD = N'$(DK_OWNER_PASSWORD)';
IF SUSER_ID(N'dk_app') IS NULL CREATE LOGIN dk_app WITH PASSWORD = N'$(DK_APP_PASSWORD)';
ELSE ALTER LOGIN dk_app WITH PASSWORD = N'$(DK_APP_PASSWORD)';
GO
USE [$(SHOP_DATABASE)];
IF USER_ID(N'dk_owner') IS NULL CREATE USER dk_owner FOR LOGIN dk_owner;
ELSE ALTER USER dk_owner WITH LOGIN = dk_owner;
IF USER_ID(N'dk_app') IS NULL CREATE USER dk_app FOR LOGIN dk_app;
ELSE ALTER USER dk_app WITH LOGIN = dk_app;
ALTER ROLE db_owner ADD MEMBER dk_owner;
ALTER ROLE db_datareader ADD MEMBER dk_app;
ALTER ROLE db_datawriter ADD MEMBER dk_app;
-- For the next number of a sequence, such as that of a guest's review.
GRANT UPDATE ON SCHEMA::dbo TO dk_app;
GO
