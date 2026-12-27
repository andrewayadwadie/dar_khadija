# Feature Specification: Dashboard overview, customers and reports

**Feature Branch**: `015-dashboard-overview-customers`
**Created**: 2026-12-15 (clarified 2026-12-26)
**Status**: Draft
**Input**: User description: "Dashboard home with today's and this month's orders and revenue, orders by status, low-stock variants, pending reviews, new messages, top products, top searches and coupon performance. Customers list with details (orders, reviews, addresses), block/unblock. Simple sales reports with export. See docs/02-product-spec.md §3.2, §3.7."

## Clarifications

### Session 2026-12-26
- Q: On which day does a sale count in the overview and the reports? → A: Delivered revenue counts on the day the order was delivered, expected revenue (confirmed, not delivered yet) on the day it was placed. No order is in both. A later return is taken off its delivery day.
- Q: Does revenue include the delivery fee that customers pay? → A: No. Revenue is what customers paid for the products after discounts, as in the coupon report (012). The sales report shows the delivery fees in their own column, so both together match the cash collected.
- Q: What may OrdersStaff see about a customer? → A: She searches by name or phone and opens a customer: name, phone, addresses, orders, messages and whether she is blocked. She cannot browse the whole list, and does not see email, birth date, total spent, reviews or coupons.
- Q: Should the reports show profit? → A: Not now, but every new order line keeps the product's cost price of that moment, so that a correct profit report stays possible. It is shown nowhere yet, and never to shoppers.
- Q: What goes into the customers CSV that only the Owner can download? → A: Name, phone, email, number of orders, total spent, last order, registration date and blocked or not. No birth dates and no addresses. A note before the download says that customers did not agree to marketing messages when they registered.
- Q: The search box in the dashboard's top bar leads to a page that does not exist, and puts the typed text into the address. What happens with it? (asked while planning) → A: 015 builds its page: the first orders, customers and products that match, each with a link to the rest. The typed text stays out of the address.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner sees the business at a glance (Priority: P1)
After signing in she sees the figures of a period (orders placed, delivered and expected revenue, average order value, new customers), compared with the period before; the orders by status, linking to the filtered list; a revenue chart; "needs attention" (late orders, low stock, reviews waiting, new messages, missing brand email, emails that do not get through); and the top products, searches and coupons.

**Why this priority**: The first screen admins use every day.

**Independent Test**: With seeded orders, the figures match SQL calculations; clicking "Pending (7)" opens the orders list with those 7.

**Acceptance Scenarios**:
1. **Given** the period picker (today, 7 days, 30 days, this month, custom), **When** she changes it, **Then** all figures, the chart and the top lists update. What describes the present moment (orders by status, "needs attention") does not depend on the period.
2. **Given** an OrdersStaff admin, **When** she opens the overview, **Then** she sees the number of orders placed, the orders by status and the late orders only: no revenue, customers, stock, messages, reviews, products, searches, coupons or email warnings. The page does not ask the API for them either, also not for the messages and the stock, which she may open from the menu.
3. **Given** an order placed on 1 December and delivered on 4 December, **When** she looks at 1 December, **Then** it is in neither revenue figure of that day any more; **When** she looks at 4 December, **Then** it is in the delivered revenue.
4. **Given** a delivered order of which one line came back a week later, **When** she looks at the delivery day, **Then** its revenue is lower by what the customer paid for that line.
5. **Given** "this month" on 26 December, **When** she reads a comparison, **Then** it compares with 1 to 26 November up to the same time of day, not with all of November.
6. **Given** "today" at 10 in the morning, **When** she reads a comparison, **Then** it compares with yesterday until 10 in the morning, not with the whole day.

---

### User Story 2 - Manager manages customers (Priority: P1)
The customers list has a search (name, phone, email), filters (gender, age range, has orders, blocked, registration date), sorting and the columns name, phone, number of orders, total spent, last order and registered. A customer's page shows her profile, addresses, orders, reviews, messages and the coupons she used, and lets the Owner and Managers block and unblock her with a reason.

**Why this priority**: Staff need it whenever a customer calls, and blocking is the only defence against repeated fake orders.

**Independent Test**: Find a customer by phone, block her with a reason, and see that her open session is refused, that she cannot sign in or order, and that unblocking lets her sign in again.

**Acceptance Scenarios**:
1. **Given** a customer is blocked, **When** she tries to sign in or order, **Then** she is refused, also in sessions that were open, and is asked to contact the shop without being told the reason (010/011).
2. **Given** a customer with open orders, **When** a Manager blocks her, **Then** she is told first how many are open; the orders stay as they are, and the orders list and page mark her as blocked.
3. **Given** a filtered list, **When** the Owner exports it, **Then** a note about marketing consent shows first, and the file has only the customers of the filter with the columns of FR-005. A Manager has no export, and the API refuses her.
4. **Given** an OrdersStaff admin, **When** she opens Customers, **Then** she sees only a search by name or phone; a customer's page shows her the name, phone, addresses, orders, messages and whether she is blocked, and the API sends nothing more.
5. **Given** a customer who deleted her account, **When** anyone searches, lists or exports, **Then** she is not there; her orders still count in every figure.

---

### User Story 3 - Owner reads sales reports (Priority: P2)
Reports for the Owner and Managers: sales by day, week or month, by category, by product, by governorate and by coupon, and cancellations and returns with their reasons. Each one can be exported as CSV.

**Why this priority**: Needed for monthly decisions, not for daily work.

**Independent Test**: For one month, the revenue of the reports by period, category, product, governorate and coupon adds up to the same total, and with the delivery fees it equals the cash collected for the orders delivered in it.

**Acceptance Scenarios**:
1. **Given** any period, **When** she compares the reports, **Then** all of them have the same total revenue. The coupon report has a row for orders without a coupon.
2. **Given** a product that was deleted or moved to another category, **When** she reads the reports, **Then** its sales are still there, with its last name and in the category it has now.
3. **Given** the cancellations report, **When** orders of the period are still open, **Then** she sees how many, because the rates can still change.
4. **Given** an OrdersStaff admin, **When** she opens a report by its address, **Then** she sees "You don't have access" and the API refuses.

---

### User Story 4 - Manager acts on low stock (Priority: P2)
The overview lists the variants that are running out or sold out, those with the least stock first, with a link to the low-stock page. That page, with its quick "adjust stock" action, exists since 004 and stays as it is.

**Why this priority**: The page works already; the overview only makes sure that nobody forgets it.

**Independent Test**: Take a variant below the threshold: it appears on the overview. Restock it from the low-stock page: it is gone from both.

**Acceptance Scenarios**:
1. **Given** more low variants than the overview shows, **When** she looks at it, **Then** she sees the total number and the link to the rest.

---

### User Story 5 - Admin sees what is waiting in the menu (Priority: P2)
The dashboard menu shows a count beside the sections with work waiting. Reviews (013) and messages (014) have theirs; this feature adds the pending orders. Deferred from 002, whose designs show these counts before the data exists.

**Why this priority**: Orders wait for a call from the shop, and nobody should have to open the list to learn that one came in.

**Independent Test**: With 3 pending orders, the menu shows 3 beside Orders; confirm one, and it shows 2 without a reload.

**Acceptance Scenarios**:
1. **Given** 3 pending orders, **When** an admin opens any dashboard page, **Then** the menu shows 3 beside Orders, also in the mobile drawer.
2. **Given** nothing is waiting in a section, **When** she looks at the menu, **Then** that section has no count.
3. **Given** an OrdersStaff admin, **When** the counts load, **Then** the API returns only those of sections she may open.

---

### User Story 6 - Staff find anything from the top bar (Priority: P2)
The search box in the top bar is on every page since 002, but led nowhere. She types an order number, a phone, a name or a product and gets one page with the first matching orders, customers and products.

**Why this priority**: The lists have searches of their own; this saves steps while a customer is on the phone. It also ends that a typed name or phone gets into the address.

**Independent Test**: Type a customer's phone: her account and her orders show, and neither the address of the page nor that of any request holds the phone.

**Acceptance Scenarios**:
1. **Given** a phone, a name, an order number, a product name or a SKU, **When** she searches, **Then** she sees up to 5 orders, 5 customers and 5 products that match, and opens each with one click.
2. **Given** more orders or products than are shown, **When** she presses "show all", **Then** the same page shows all matches of that group, with pages. (The product list keeps its search in the address, so the text cannot go there.)
3. **Given** nothing matches, **When** the page opens, **Then** one text says so and names what can be searched.
4. **Given** she reloads the page, **When** it opens, **Then** the text is gone, and the page asks for one.

### Edge Cases
- Counts fail to load → the menu works as usual without them; they never move its links.
- One part of the overview fails to load → that part says so and can be tried again; the others stay.
- The shop has no orders yet, or none in the period → zeros and a short text, never empty axes. When the period before was 0, no percentage shows.
- An order refused at the door as a whole → it was never delivered, so it is in no revenue; it counts as returned.
- An order that is pending → it is an order placed, but not expected revenue until the shop confirms it.
- Times are in Cairo; day boundaries in Cairo time, also on the two days a year when the clock changes. A week starts on Saturday.
- Large ranges: the chart has one bar per day up to 62 days, and one per month above. A period is at most 366 days.
- "Today" and "7 days" → the chart still shows the last 14 days, as in the design, so that it never has a single bar.
- The report of one coupon (012) counts uses on the day of the order, with orders still on their way. The sales report by coupon counts delivered orders. Both screens say what they count.
- Two admins block or unblock the same customer at once → the second one is told that it changed and sees the present state.
- A blocked customer wants her account deleted → she cannot sign in to do it. The shop unblocks her first; deletion by staff is out of scope.
- A blocked customer registers with another phone → she is a new customer. A block belongs to an account, not to a person.
- A name written so that it turns the reading direction, or a CSV value that starts like a formula → shown and exported as plain text.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The overview MUST show, for a chosen period: orders placed, delivered revenue, expected revenue, average order value, new customers, a revenue chart, top products, top searches (marking those without results) and top coupons. Independent of the period it MUST show the orders by status and "needs attention" (late orders, low stock, reviews waiting, new messages, missing brand email, emails that do not get through). Order staff get only the orders placed, the orders by status and the late orders; everything else on the overview is for the Owner and Managers, also what order staff may open elsewhere (messages, stock). The period starts as "today".
- **FR-001a**: **Delivered revenue** MUST be what customers paid for the lines they kept, after discounts and without delivery fees, of the orders that are Delivered, on the day of delivery. **Expected revenue** MUST be the same for the orders that are Confirmed, Preparing or Shipped, on the day they were placed. Pending, Cancelled and Returned orders are in neither. A later return lowers the figure of the delivery day.
- **FR-001b**: The average order value MUST be the delivered revenue divided by the number of orders delivered in the period. The number of orders placed counts every order of the period, whatever happened to it since. New customers are the accounts registered in the period.
- **FR-001c**: Every figure of a period except the expected revenue MUST be compared with the period of the same length just before it (what was expected then has mostly been delivered since, so comparing it would always show a rise); "this month" is compared with the same days of last month. A period that ends today is not over yet, so the one before MUST end at the same time of day; only when last month was shorter does it count as a whole. Figures MAY be at most 2 minutes old, and the overview says when they were taken.
- **FR-002**: The Owner and Managers MUST be able to list, search (words of the name, whole phone or whole email), filter, sort and view customers with their orders, reviews, addresses, messages and coupon use. "Number of orders" counts every order she placed, "total spent" is the delivered revenue of her orders, and her page also shows how many were cancelled or returned. Customer pages are for reading: staff do not edit a profile or an address there.
- **FR-002a**: OrdersStaff MUST be able to search customers by name or phone only, with at most 10 results, and to see of a customer her name, phone, addresses, orders, messages and whether she is blocked. The API MUST NOT send them the email, birth date, gender, total spent, reviews, coupons or the reason of a block, nor a list without a search.
- **FR-003**: The Owner and Managers MUST be able to block and unblock customers. Blocking needs a reason (3 to 300 characters), ends all her sessions at once and leaves her orders and reviews as they are. Her page shows the reason, who blocked her and when. The orders list and an order's page mark a blocked customer, and before blocking the admin is told how many of her orders are open. Both actions MUST be in the audit log without the reason, and unblocking removes the reason. She is never told it.
- **FR-004**: Reports MUST cover delivered revenue by day, week or month, by category, by product, by governorate and by coupon, for the Owner and Managers, with CSV export. The report by period MUST also show the orders placed, orders delivered, discounts and, in a column of its own, the delivery fees; revenue and fees together equal the cash collected. Categories are those the products have today, grouped under their main category. A CSV file has at most 10,000 rows; when there are more, nothing is downloaded and a text asks her to choose a shorter period.
- **FR-004a**: The cancellations and returns report MUST count the orders placed in the period: how many were cancelled, by whom and for which reason; how many came back whole; the value of the returned lines, which is their price after discounts, also when the order was refused at the door and never paid; the rates of both; and how many are still open.
- **FR-005**: The customers CSV MUST be Owner-only, follow the current search and filters, and contain name, phone, email, number of orders, total spent, last order, registration date and whether she is blocked: no birth date, gender or address. Before the download a note says that customers did not agree to marketing messages when they registered. The file has at most 10,000 rows; when there are more, nothing is downloaded and a text asks her to narrow the search or the filters.
- **FR-006**: The low-stock list (below the threshold of the settings, sold out first; 004) MUST be on the overview with its total and a link to the page where stock is adjusted.
- **FR-007**: The dashboard menu MUST show the number of pending orders, pending reviews (built in 013) and new messages (built in 014), limited to the sections the admin's role may open, and refresh while she works. Screen readers MUST hear what each number counts.
- **FR-008**: From this feature on, every order line MUST keep the cost price its product had when the order was placed, or nothing when it had none. It is part of no answer, screen, export or audit entry yet, and never reaches shoppers.
- **FR-009**: Names, phones, emails, addresses, birth dates and reasons of a block MUST NOT go into a log, a cache key, an address of the site or an audit value. Every export MUST be recorded in the audit log with its kind and number of rows. The reason of a block is emptied with the account.
- **FR-010**: The search in the top bar MUST find orders, customers and products by the same rules as their own searches, show at most 5 of each, on request all orders or products found with pages, and keep the typed text out of every address. It works for every role; the customers it shows are those of FR-002a.

### Key Entities
- **Customer** gains the reason of a block, who set it and when.
- **OrderItem** gains the cost price at the time of the order.
- Reads Orders, OrderItems, Customers, Addresses, Reviews, ContactMessages, SearchLog, Coupons and their uses, Variants, Categories and Governorates.

## Success Criteria *(mandatory)*
- **SC-001**: Overview loads in < 1 s p95 for a 30-day range with 50k orders: every request the page makes for the Owner, sent at the same time, is answered by then.
- **SC-002**: The figures match reconciliation queries exactly for the moment they were taken, and the reports of one period agree with each other and with the overview to the piastre.
- **SC-003**: The customers list, with any search or filter, answers in < 1 s p95 with 50k customers and 50k orders.
- **SC-004**: Staff find a customer by phone and see her last order in under 20 seconds.
- **SC-005**: After a block, no request of an open session of hers succeeds.

## Assumptions
- No external analytics in the dashboard (storefront analytics in 016).
- Out of scope: a profit report (only the cost is kept, FR-008), editing or deleting a customer by staff, her bag and favourites, sending messages to customers, and reports by email.
- The menu shows no count beside Stock, although the design draws one: a low variant is not a task that ends, and the overview lists it.
- CSV files have Arabic column names, as the existing ones have.
- The overview has a design (`docs/design/001/dashboard-desktop.png`, with the brand email warning of 003). The period picker, the expected revenue, the late orders and the top coupons are not in it. For the customers list, a customer's page, the block dialog, the reports and the search page there is no design image. All of these use the exception of constitution principle V: existing design-system parts, new parts in docs/03 and the gallery first, and Andrew approves the screens from screenshots.
