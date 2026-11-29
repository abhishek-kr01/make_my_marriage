    # Make My Marriage

## Product Requirements Document (PRD)

**Tagline:** Plan Together. Celebrate Together.

| Document Information | Details                                             |
| -------------------- | --------------------------------------------------- |
| Product Name         | Make My Marriage                                    |
| Document Version     | 1.0                                                 |
| Document Type        | Product Requirements Document                       |
| Date                 | 25 November 2026                                    |
| Status               | Initial product specification                       |
| Product Category     | Wedding Management & Collaboration                  |
| Target Market        | India                                               |
| Target Platform      | Responsive Web Application / PWA                    |
| Business Model       | Free beta, followed by one-time payment per wedding |
| Development Model    | Solo Developer                                      |

---

# 1. Executive Summary

Make My Marriage is an all-in-one digital wedding management platform designed to simplify wedding planning, family collaboration, guest communication and wedding experiences.

Indian weddings typically involve multiple ceremonies, numerous vendors, hundreds of guests, significant expenses and coordination between several family members.

Currently, these activities are frequently managed through disconnected tools such as spreadsheets, WhatsApp groups, notebooks, email, photo-sharing platforms and phone calls.

Make My Marriage brings these activities together into a single wedding-centric workspace where couples and their families can collaboratively manage the entire wedding journey.

The platform enables organizers to:

- Create and manage a wedding workspace.
- Collaborate with family members.
- Organize wedding events and ceremonies.
- Manage tasks and wedding checklists.
- Track wedding expenses.
- Manage and discover vendors.
- Manage guests and digital invitations.
- Collect RSVPs without requiring guest registration.
- Create personalized wedding websites.
- Share wedding livestreams.
- Collect, organize and share wedding photographs.

The product will prioritize simplicity, accessibility, mobile usability, privacy and an effortless guest experience.

---

# 2. Product Vision

## 2.1 Vision Statement

To become a trusted digital companion for couples and families, simplifying every stage of their wedding journey through one connected platform.

## 2.2 Mission Statement

To reduce the stress, confusion and fragmentation associated with wedding planning by providing an intuitive digital solution for planning, collaboration, guest communication and preserving wedding memories.

## 2.3 Value Proposition

**One wedding. One workspace. Everything connected.**

Make My Marriage combines wedding planning tools with guest-facing experiences, allowing families to manage their wedding without relying on multiple disconnected applications.

## 2.4 Product Positioning

Make My Marriage is primarily a wedding management and collaboration product.

It is not:

- A professional enterprise project management system.
- A wedding vendor marketplace.
- A wedding social networking platform.
- A financial management or budgeting application.
- A video broadcasting service.
- A wedding planning agency.

These distinctions will guide future product decisions.

---

# 3. Problem Statement

Wedding planning requires coordination across multiple people, activities and services.

The major problems include:

## 3.1 Fragmented Planning

Wedding information is distributed across spreadsheets, messaging applications, notebooks and personal conversations.

There is no centralized source of information accessible to everyone involved.

## 3.2 Family Coordination

Multiple family members participate in wedding preparations, but responsibilities, deadlines and progress are not always clearly communicated.

## 3.3 Expense Tracking

Wedding expenses are difficult to consolidate because different organizers make payments at different times.

Families often lack an accurate understanding of total money spent.

## 3.4 Vendor Coordination

Vendor contacts, agreed costs, bookings and service details are scattered across messages and phone calls.

## 3.5 Guest Management

Maintaining guest lists, tracking invitations and understanding how many people will attend becomes difficult as the number of guests increases.

## 3.6 Guest Communication

Guests repeatedly contact organizers for wedding dates, event details, venue addresses and other information.

## 3.7 Wedding Photo Sharing

Wedding photographs are distributed across personal phones, photographers, messaging groups and cloud storage platforms.

Collecting and sharing these photographs is inconvenient.

## 3.8 Remote Wedding Participation

Guests who cannot physically attend the wedding need an easy way to access livestreams.

---

# 4. Product Goals and Objectives

## 4.1 Primary Goals

1. Provide a centralized wedding management workspace.
2. Simplify collaboration between couples and family members.
3. Reduce manual planning and coordination efforts.
4. Provide accurate expense and guest attendance information.
5. Simplify digital invitations and RSVP collection.
6. Deliver a seamless, login-free guest experience.
7. Provide personalized wedding websites.
8. Make wedding photo collection and sharing convenient.
9. Build a reliable foundation for future commercial expansion.

## 4.2 Product Principles

Every feature should follow these principles:

- Simplicity over unnecessary complexity.
- Wedding-centric rather than user-centric organization.
- Mobile-first user experience.
- Minimal friction for guests.
- Consistent information across modules.
- Shared access among organizers.
- Privacy by default for sensitive information.
- Configurable wedding events across different traditions.
- Sustainable operational costs.
- Incremental product development.

---

# 5. Target Audience

## 5.1 Primary Users

### Couples

Individuals planning their own wedding who require a centralized solution to manage preparations, expenses, vendors and guests.

### Family Members

Parents, siblings, relatives and trusted individuals actively participating in wedding planning.

## 5.2 Secondary Users

### Wedding Guests

Invited individuals and families who need access to:

- Wedding invitations.
- Event information.
- RSVP submission.
- Venue directions.
- Wedding websites.
- Photo galleries.
- Livestreams.

Guests will not be required to register or authenticate.

## 5.3 Future Target Audience

- Professional wedding planners.
- Wedding planning agencies.
- Destination wedding organizers.
- Wedding photographers.
- Wedding venues.
- International wedding customers.

These audiences are not primary targets for the first release.

---

# 6. Product Scope

## 6.1 In-Scope Modules

| ID  | Module                                |
| --- | ------------------------------------- |
| M01 | Public Landing Website                |
| M02 | Authentication and Account Management |
| M03 | Wedding Workspace                     |
| M04 | Wedding Dashboard                     |
| M05 | Organizer Management                  |
| M06 | Wedding Event Management              |
| M07 | Tasks and Checklists                  |
| M08 | Wedding Calendar                      |
| M09 | Expense Tracking                      |
| M10 | Vendor Management                     |
| M11 | Vendor Discovery                      |
| M12 | Guest Management                      |
| M13 | Digital Invitations                   |
| M14 | RSVP Management                       |
| M15 | Wedding Website Builder               |
| M16 | Wedding Photo Gallery                 |
| M17 | Livestream Management                 |
| M18 | Email Communication                   |
| M19 | Reports and Exports                   |
| M20 | Settings and Privacy                  |
| M21 | Minimal Platform Administration       |

Platform administration is an internal operational capability rather than an additional wedding-facing module.

## 6.2 Platform Scope

- Responsive desktop web application.
- Responsive tablet experience.
- Mobile-first organizer dashboard.
- Mobile-first guest-facing pages.
- Basic Progressive Web Application support.
- Browser-based access without mandatory installation.

## 6.3 Market Scope

The initial product will focus on Indian weddings while supporting customizable ceremonies rather than enforcing a particular religion, culture or wedding tradition.

The initial interface will use English, with future localization considered for Hindi and regional languages.

Indian Rupees (INR) will be the initial expense currency.

---

# 7. User Roles and Permissions

## 7.1 Wedding Admin

A Wedding Admin is an authenticated organizer responsible for managing the wedding workspace.

The person creating the wedding automatically becomes an Admin.

Both partners can hold Admin access.

Responsibilities include:

- Managing wedding information.
- Managing events, tasks, vendors and expenses.
- Managing guests and invitations.
- Publishing the wedding website.
- Managing galleries and livestreams.
- Inviting other organizers.
- Managing organizer access.
- Removing managers.
- Assigning additional Admins.
- Managing sensitive workspace-level operations.

## 7.2 Wedding Manager

A Wedding Manager is an authenticated organizer invited to collaborate within a wedding workspace.

Managers may be family members, relatives, friends or trusted individuals.

Managers have access to all regular wedding planning and management functionality.

Managers cannot manage organizer membership or perform destructive workspace-level administrative operations.

## 7.3 Guest

Guests are unauthenticated visitors who access specific wedding experiences through authorized links.

Guest is not an authenticated application role.

Guests cannot access the organizer dashboard or internal planning information.

## 7.4 Platform Administrator

The platform administrator operates Make My Marriage itself.

This is a separate internal platform-level identity and not a wedding organizer role.

Responsibilities include:

- Managing platform accounts.
- Handling abuse reports.
- Suspending accounts or weddings when necessary.
- Monitoring operational usage.
- Providing user support.

Platform administrators should not routinely access private wedding data or photographs.

## 7.5 Permission Matrix

| Functionality               | Admin | Manager | Guest |
| --------------------------- | ----- | ------- | ----- |
| View wedding dashboard      | Yes   | Yes     | No    |
| Update wedding information  | Yes   | Yes     | No    |
| Manage events               | Yes   | Yes     | No    |
| Manage tasks                | Yes   | Yes     | No    |
| Manage expenses             | Yes   | Yes     | No    |
| Manage vendors              | Yes   | Yes     | No    |
| Discover vendors            | Yes   | Yes     | No    |
| Manage guests               | Yes   | Yes     | No    |
| Send invitations            | Yes   | Yes     | No    |
| Manage RSVPs                | Yes   | Yes     | No    |
| Customize wedding website   | Yes   | Yes     | No    |
| Publish wedding website     | Yes   | Yes     | No    |
| Manage galleries            | Yes   | Yes     | No    |
| Configure livestreams       | Yes   | Yes     | No    |
| Export planning information | Yes   | Yes     | No    |
| Invite organizers           | Yes   | No      | No    |
| Remove managers             | Yes   | No      | No    |
| Manage organizer roles      | Yes   | No      | No    |
| Mark wedding completed      | Yes   | No      | No    |
| Delete wedding workspace    | Yes   | No      | No    |
| View authorized invitation  | Yes   | Yes     | Yes   |
| Submit personal RSVP        | N/A   | N/A     | Yes   |
| View authorized gallery     | Yes   | Yes     | Yes   |
| Upload permitted photos     | Yes   | Yes     | Yes   |
| Watch permitted livestream  | Yes   | Yes     | Yes   |

Admin and Manager dashboards should remain visually consistent, with administrative actions hidden or disabled for Managers.

---

# 8. Wedding Workspace Model

The wedding is the central organizational entity of the product.

## 8.1 Workspace Rules

- One wedding can have multiple organizers.
- One organizer account can belong to only one wedding in the initial release.
- A new account can either create a wedding or join an existing wedding.
- Each wedding must have at least one active Admin.
- Wedding information is shared among all authorized organizers.
- All events, tasks, expenses, vendors, guests, invitations and media belong to a wedding workspace.
- Wedding data must be isolated from other wedding workspaces.
- Guests receive access only to explicitly authorized wedding-facing information.

## 8.2 Wedding Lifecycle

| Status    | Description                                     |
| --------- | ----------------------------------------------- |
| Planning  | Wedding preparations are underway               |
| Completed | Organizers have marked the wedding as completed |
| Archived  | Optional future lifecycle state                 |

Upcoming and ongoing ceremony indicators may be derived from event dates rather than requiring separate manually maintained wedding statuses.

Completed weddings will remain accessible according to the product's retention policy.

## 8.3 Account Membership Rules

- An account already associated with a wedding cannot join another wedding.
- An invited organizer must accept the invitation using the intended email identity.
- An organizer may leave a wedding voluntarily.
- Admins may remove Managers.
- Removal immediately revokes access to the wedding.
- Existing tasks and expense records remain part of the wedding.
- The last remaining Admin cannot leave or delete their account without appointing another Admin or deleting the workspace.
- An account without an active wedding membership may create or join a wedding.

Historical multi-wedding access is outside the initial scope.

---

# 9. Functional Requirements

# M01 — Public Landing Website

## Objective

Introduce the product, communicate its benefits and convert visitors into registered organizers.

## Functional Requirements

| ID      | Requirement                                             |
| ------- | ------------------------------------------------------- |
| LAND-01 | Display product branding and primary value proposition. |
| LAND-02 | Showcase major product features.                        |
| LAND-03 | Explain how the platform works.                         |
| LAND-04 | Display wedding website theme previews.                 |
| LAND-05 | Provide registration and login entry points.            |
| LAND-06 | Display frequently asked questions.                     |
| LAND-07 | Provide contact and support information.                |
| LAND-08 | Provide privacy policy and terms of service.            |
| LAND-09 | Communicate current pricing or free-beta availability.  |
| LAND-10 | Provide responsive layouts across supported devices.    |

## Public Pages

- Home.
- Features.
- Wedding website templates.
- Pricing or beta information.
- About.
- Contact.
- FAQ.
- Privacy policy.
- Terms and conditions.
- Login.
- Registration.

These may initially be consolidated into a smaller number of pages.

## Acceptance Criteria

- A visitor can understand the product without creating an account.
- Registration and login are easily accessible.
- Private wedding information is never exposed through public marketing pages.
- The website functions correctly on mobile and desktop browsers.

---

# M02 — Authentication and Account Management

## Objective

Provide secure individual accounts for wedding organizers.

## Functional Requirements

| ID      | Requirement                                                       |
| ------- | ----------------------------------------------------------------- |
| AUTH-01 | Register using name, email and password.                          |
| AUTH-02 | Establish mailbox ownership during eligible recovery or organizer invitation acceptance. |
| AUTH-03 | Log in using valid credentials.                                   |
| AUTH-04 | Log out securely.                                                 |
| AUTH-05 | Request password reset through email.                             |
| AUTH-06 | Reset password using a valid recovery link.                       |
| AUTH-07 | Update personal profile information.                              |
| AUTH-08 | Upload or change profile photograph.                              |
| AUTH-09 | Change account password.                                          |
| AUTH-10 | Delete personal account subject to membership rules.              |
| AUTH-11 | Maintain secure authenticated sessions.                           |
| AUTH-12 | Redirect users to the correct onboarding or dashboard experience. |

## Account Information

- Full name.
- Email address.
- Password credentials.
- Profile photograph.
- Internal mailbox ownership evidence, when established.
- Wedding membership.
- Account status.
- Account creation date.

## Business Rules

- Email addresses must be unique.
- Signup permits immediate wedding creation. Private workspace access requires an active, authorized membership. Apply the ownership-conflict hold described in the API specification.
- Signup and password reset accept 8–128 characters, including spaces. Per-device session management is outside V1.
- Password recovery responses must not unnecessarily disclose account existence.
- Invalid, expired, or revoked organizer invitation and recovery links must be rejected.
- Guests do not use this authentication system.

## Acceptance Criteria

- A new user can register and log in without a separate mailbox verification step.
- Recovery or organizer account claiming restricts access to a conflicting existing workspace until securely resolved.
- A user can recover a forgotten password.
- An authenticated organizer cannot access another wedding by modifying a URL.
- Logging out invalidates the active session as applicable.

---

# M03 — Wedding Workspace

## Objective

Allow couples to create and configure the central wedding workspace.

## Functional Requirements

| ID     | Requirement                                                          |
| ------ | -------------------------------------------------------------------- |
| WED-01 | Create a wedding workspace.                                          |
| WED-02 | Update wedding information.                                          |
| WED-03 | Upload wedding cover and couple photographs.                         |
| WED-04 | Configure the primary wedding date.                                  |
| WED-05 | Configure the primary wedding location.                              |
| WED-06 | Display wedding countdown.                                           |
| WED-07 | Manage wedding lifecycle status.                                     |
| WED-08 | Mark a wedding as completed as Admin.                                         |
| WED-09 | Access completed wedding information.                                |
| WED-10 | Delete a wedding with Admin authorization and explicit confirmation. |

## Wedding Information

| Field                            | Requirement                        |
| -------------------------------- | ---------------------------------- |
| Wedding title                    | Required                           |
| Partner one's name               | Required                           |
| Partner two's name               | Required                           |
| Primary wedding date             | Optional during setup              |
| Primary wedding city or location | Optional                           |
| Wedding cover photograph         | Optional                           |
| Couple photograph                | Optional                           |
| Wedding description              | Optional                           |
| Wedding tradition                | Optional                           |
| Estimated guest count            | Optional                           |
| Wedding timezone                 | Required, defaults to Asia/Kolkata |

## Onboarding Flow

1. Register an account.
2. Choose to create a wedding or join through a valid emailed organizer invitation.
3. Enter wedding information when creating a workspace.
4. Create the wedding and its first Admin membership together.
5. Open the wedding dashboard.

## Business Rules

- A wedding may initially be created without a confirmed date.
- No wedding budget is required.
- Wedding traditions must not restrict the available event types.
- The wedding date can be changed.
- Changing the wedding date does not automatically modify independently scheduled events.
- A countdown is displayed only when a valid date exists.

## Acceptance Criteria

- An authenticated organizer without an active membership can create a wedding.
- The creator receives Admin access.
- The wedding appears consistently across all related modules.
- An organizer cannot create a second wedding while belonging to an existing wedding.

---

# M04 — Wedding Dashboard

## Objective

Provide a centralized overview of wedding preparations and relevant information.

## Functional Requirements

| ID      | Requirement                                                       |
| ------- | ----------------------------------------------------------------- |
| DASH-01 | Display wedding identity and countdown.                           |
| DASH-02 | Display total and upcoming events.                                |
| DASH-03 | Display task completion statistics.                               |
| DASH-04 | Display pending and overdue tasks.                                |
| DASH-05 | Display total recorded expenses.                                  |
| DASH-06 | Display guest invitation and RSVP statistics.                     |
| DASH-07 | Display expected attendee count.                                  |
| DASH-08 | Display vendor statistics.                                        |
| DASH-09 | Display upcoming event schedules.                                 |
| DASH-10 | Display recent expense records.                                   |
| DASH-11 | Provide quick actions for frequently used functionality.          |
| DASH-12 | Refresh displayed information following successful modifications. |

## Dashboard Components

- Wedding overview banner.
- Wedding countdown.
- Event summary.
- Task completion progress.
- Expense summary.
- Guest and RSVP statistics.
- Vendor summary.
- Upcoming events.
- Pending and overdue tasks.
- Recent expenses.
- Quick action shortcuts.

## Metric Definitions

**Task completion percentage**

Completed tasks divided by total tasks, multiplied by 100.

If no tasks exist, display an appropriate empty state.

**Total expenses**

The sum of all active expense records.

**Expected attendees**

Sum confirmed attendees from eligible issued groups. An accepted group contributes one primary recipient plus its additional guests.

**RSVP response rate**

Eligible issued invitations with an accepted or declined response divided by all eligible issued invitations, multiplied by 100. Display an empty state when no invitations are eligible.

**Confirmed vendors**

Vendors currently marked as Confirmed.

## Business Rules

- Dashboard values must be derived from actual module records.
- Vendor agreed costs must not be counted as actual expenses.
- Pending RSVPs must not be counted as confirmed attendees.
- Real-time WebSocket synchronization is not required.
- No artificial wedding readiness score will be introduced.

## Acceptance Criteria

- Adding an expense updates the total expense value after refresh.
- Completing a task updates task progress.
- Submitting an RSVP updates guest statistics.
- Empty workspaces display helpful onboarding actions rather than misleading statistics.

---

# M05 — Organizer Management

## Objective

Enable couples to collaboratively manage wedding preparations with family members.

## Functional Requirements

| ID     | Requirement                                                      |
| ------ | ---------------------------------------------------------------- |
| ORG-01 | Display all wedding organizers.                                  |
| ORG-02 | Invite organizers through email.                                 |
| ORG-03 | Assign Admin or Manager access during authorized invitation.     |
| ORG-04 | Accept organizer invitations.                                    |
| ORG-05 | Display pending invitation status.                               |
| ORG-06 | Resend organizer invitations.                                    |
| ORG-07 | Cancel pending invitations.                                      |
| ORG-08 | Remove Managers.                                                 |
| ORG-09 | Change organizer roles through authorized Admin actions.         |
| ORG-10 | Allow organizers to leave a wedding subject to membership rules. |

## Organizer Information

- Name.
- Email address.
- Profile photograph.
- Relationship to couple (optional).
- Wedding role.
- Membership status.
- Joining date.

## Organizer Invitation Status

- Pending.
- Accepted.
- Expired.
- Cancelled.

## Business Rules

- Only Admins can manage organizer membership.
- Organizer invitation links must expire.
- Duplicate active memberships are prohibited.
- Invitations must not be accepted using unrelated email identities.
- The last Admin cannot be removed or demoted.
- Removing a Manager must not delete their historical wedding contributions.
- Tasks assigned to a removed Manager should become unassigned or be reassigned.

## Acceptance Criteria

- An Admin can invite their partner as another Admin.
- An Admin can invite a family member as a Manager.
- The invited organizer can register and join the correct wedding.
- Managers cannot invite or remove organizers.
- Removed organizers immediately lose authorized access.

---

# M06 — Wedding Event Management

## Objective

Allow organizers to plan multiple wedding ceremonies and events.

## Functional Requirements

| ID     | Requirement                                        |
| ------ | -------------------------------------------------- |
| EVT-01 | Create custom wedding events.                      |
| EVT-02 | Select optional predefined event suggestions.      |
| EVT-03 | Update event details.                              |
| EVT-04 | Delete events with dependency handling.            |
| EVT-05 | View events chronologically.                       |
| EVT-06 | View event details.                                |
| EVT-07 | Configure event location and venue.                |
| EVT-08 | Assign an optional event coordinator.              |
| EVT-09 | Associate tasks, expenses and vendors with events. |
| EVT-10 | Associate albums and livestreams with events.      |
| EVT-11 | Control guest-facing event visibility.             |
| EVT-12 | Mark events as planned, completed or cancelled.    |

## Event Suggestions

- Engagement.
- Mehendi.
- Haldi.
- Sangeet.
- Tilak.
- Baraat.
- Wedding ceremony.
- Nikah.
- Anand Karaj.
- Reception.
- Other/custom ceremony.

The suggestions must remain culturally inclusive and customizable.

## Event Information

| Field                  | Requirement               |
| ---------------------- | ------------------------- |
| Event name             | Required                  |
| Description            | Optional                  |
| Date                   | Optional for draft events |
| Start time             | Optional                  |
| End date and time      | Optional                  |
| Venue name             | Optional                  |
| Venue address          | Optional                  |
| Maps link              | Optional                  |
| Dress code             | Optional                  |
| Event cover photograph | Optional                  |
| Event coordinator      | Optional                  |
| Event visibility       | Required                  |
| Event status           | Required                  |

## Event Status

- Draft.
- Scheduled.
- Completed.
- Cancelled.

## Event Visibility

- Organizers only.
- Invited guests.
- Published wedding website.

Private event details must only appear for guests invited to that event.

## Business Rules

- Events can occur on different dates and at different venues.
- Overlapping events are permitted.
- The event end date and time cannot precede its start.
- Draft events without dates cannot appear as confirmed scheduled ceremonies.
- Deleting an event must not silently delete its associated financial records.
- Existing linked records must be unlinked, reassigned or explicitly handled.

## Acceptance Criteria

- Organizers can create and manage multiple custom ceremonies.
- Events appear in chronological order.
- Published event details appear on the appropriate guest-facing pages.
- Private events are inaccessible to unauthorized guests.
- Event changes are reflected consistently across the dashboard, calendar and website.

---

# M07 — Tasks and Checklists

## Objective

Provide a simple collaborative task management system for wedding preparations.

## Functional Requirements

| ID      | Requirement                                           |
| ------- | ----------------------------------------------------- |
| TASK-01 | Create wedding tasks.                                 |
| TASK-02 | Update and delete tasks.                              |
| TASK-03 | Assign tasks to wedding organizers.                   |
| TASK-04 | Associate tasks with wedding events.                  |
| TASK-05 | Configure due dates.                                  |
| TASK-06 | Configure task priority.                              |
| TASK-07 | Update task status.                                   |
| TASK-08 | View all wedding tasks.                               |
| TASK-09 | View tasks assigned to the current organizer.         |
| TASK-10 | Filter tasks by status, event, priority and assignee. |
| TASK-11 | Search tasks.                                         |
| TASK-12 | Identify overdue tasks.                               |
| TASK-13 | Display task completion progress.                     |
| TASK-14 | Provide reusable wedding checklist suggestions.       |
| TASK-15 | Provide list and Kanban board views.                  |

## Task Information

- Task title.
- Description.
- Assigned organizer.
- Associated wedding event.
- Priority.
- Due date.
- Status.
- Creator.
- Creation and modification timestamps.

## Task Status

- Pending.
- In Progress.
- Completed.

## Task Priority

- Low.
- Medium.
- High.

## Checklist Examples

- Finalize wedding date.
- Book wedding venue.
- Finalize caterer.
- Hire photographer.
- Purchase wedding outfits.
- Prepare guest list.
- Send wedding invitations.
- Confirm RSVP responses.
- Prepare ritual requirements.
- Confirm vendor arrangements.
- Prepare wedding photo-sharing QR code.

## Business Rules

- Tasks may exist without an assigned organizer.
- Tasks may exist without an associated event.
- Tasks may exist without a due date.
- Incomplete tasks past their due date are marked overdue.
- Completed tasks are not considered overdue.
- Any organizer can update wedding tasks regardless of assignment.
- Checklist suggestions must not create duplicate tasks without confirmation.

## Acceptance Criteria

- Organizers can create, assign and complete tasks.
- Users can filter tasks assigned to themselves.
- Overdue tasks are identified correctly.
- Task completion statistics remain consistent with dashboard values.
- Applying a checklist template allows users to select relevant tasks.

---

# M08 — Wedding Calendar

## Objective

Provide a consolidated visual representation of wedding schedules and deadlines.

## Functional Requirements

| ID     | Requirement                                                |
| ------ | ---------------------------------------------------------- |
| CAL-01 | Display a monthly calendar.                                |
| CAL-02 | Display scheduled wedding events.                          |
| CAL-03 | Display task deadlines.                                    |
| CAL-04 | Navigate between months.                                   |
| CAL-05 | Distinguish events from tasks visually.                    |
| CAL-06 | Open event or task information directly from the calendar. |
| CAL-07 | Return to the current date.                                |

## Business Rules

- Calendar items are derived from existing events and tasks.
- The calendar does not maintain separate duplicated event records.
- Items without dates are omitted from the calendar.
- Date and time displays follow the wedding timezone.

## Acceptance Criteria

- Creating a dated event adds it to the calendar.
- Updating a task deadline updates its calendar placement.
- Users can distinguish wedding events from task deadlines.

---

# M09 — Expense Tracking

## Objective

Track actual wedding spending and provide a clear understanding of expenditure.

The module is an expense tracker, not a budgeting system.

## Functional Requirements

| ID     | Requirement                                                 |
| ------ | ----------------------------------------------------------- |
| EXP-01 | Add expense records.                                        |
| EXP-02 | Update expense records.                                     |
| EXP-03 | Delete expense records.                                     |
| EXP-04 | Categorize expenses.                                        |
| EXP-05 | Create custom expense categories.                           |
| EXP-06 | Associate expenses with wedding events.                     |
| EXP-07 | Associate expenses with vendors.                            |
| EXP-08 | Record who paid for an expense.                             |
| EXP-09 | Record payment method.                                      |
| EXP-10 | Upload supporting receipt or bill images.                        |
| EXP-11 | Display total wedding spending.                             |
| EXP-12 | Display category-wise, event-wise and vendor-wise spending. |
| EXP-13 | Search and filter expenses.                                 |
| EXP-14 | Export expense records.                                     |

## Expense Information

| Field              | Requirement |
| ------------------ | ----------- |
| Expense title      | Required    |
| Amount             | Required    |
| Expense category   | Required    |
| Expense date       | Required    |
| Wedding event      | Optional    |
| Vendor             | Optional    |
| Paid by            | Optional    |
| Payment method     | Optional    |
| Notes              | Optional    |
| Receipt attachment | Optional    |

## Expense Categories

- Venue.
- Catering.
- Decoration.
- Photography.
- Videography.
- Clothing.
- Jewelry.
- Makeup.
- Invitations.
- Entertainment.
- Rituals and ceremonies.
- Gifts.
- Transportation.
- Accommodation.
- Miscellaneous.
- Custom category.

Transportation and accommodation may be recorded as expenses even though dedicated logistics modules are excluded.

## Payment Methods

- Cash.
- UPI.
- Debit or credit card.
- Bank transfer.
- Cheque.
- Other.

## Business Rules

- Amounts must be valid positive monetary values.
- Expense calculations must preserve monetary precision.
- All organizers can view all wedding expenses.
- Vendor agreed costs do not automatically create expense records.
- Deleting a vendor or event must not silently delete related expenses.
- No private financial information sections are provided between organizers.
- No budgets, allocations, payment schedules or installment workflows are included.

## Acceptance Criteria

- Adding a ₹25,000 expense increases total recorded spending by ₹25,000.
- Editing or deleting an expense updates all related totals.
- Organizers can filter expenses by category, event and vendor.
- Receipt attachments remain inaccessible to unauthorized users.
- Exported financial totals match the application.

---

# M10 — Vendor Management

## Objective

Organize vendor contacts, services, agreed costs and booking status.

## Functional Requirements

| ID     | Requirement                                      |
| ------ | ------------------------------------------------ |
| VEN-01 | Add vendors manually.                            |
| VEN-02 | Update vendor details.                           |
| VEN-03 | Delete vendors.                                  |
| VEN-04 | Categorize vendors.                              |
| VEN-05 | Associate vendors with multiple wedding events.  |
| VEN-06 | Record optional agreed service cost.             |
| VEN-07 | Manage vendor status.                            |
| VEN-08 | Store vendor contact information.                |
| VEN-09 | Add vendor notes.                                |
| VEN-10 | View associated expenses.                        |
| VEN-11 | Search and filter vendors.                       |
| VEN-12 | Initiate phone, email or WhatsApp communication. |

## Vendor Information

- Business name.
- Vendor category.
- Contact person.
- Phone number.
- Email address.
- Business address.
- Website or social media link.
- Associated events.
- Agreed service cost.
- Booking status.
- Notes.

## Vendor Categories

- Photography.
- Videography.
- Catering.
- Decoration.
- Wedding venues.
- Makeup and styling.
- Mehendi.
- Entertainment.
- Florists.
- Wedding invitations.
- Ceremony services.
- Clothing and jewelry.
- Other services.

## Vendor Status

- Shortlisted.
- Contacted.
- Confirmed.
- Completed.
- Cancelled.

## Business Rules

- A vendor may provide services for multiple events.
- A vendor's agreed cost is informational.
- Actual money spent is recorded through expenses.
- Vendor records do not require vendor accounts.
- Vendor communication is handled through external communication applications.
- No internal booking or payment functionality is provided.

## Acceptance Criteria

- Organizers can add and manage vendor records.
- Vendors can be linked to multiple events.
- Vendor status is reflected in dashboard statistics.
- Adding an agreed vendor cost does not increase recorded spending.

---

# M11 — Vendor Discovery

## Objective

Help organizers discover nearby wedding-related businesses.

## Functional Requirements

| ID      | Requirement                                               |
| ------- | --------------------------------------------------------- |
| DISC-01 | Search vendors by business category or keyword.           |
| DISC-02 | Search using a city or locality.                          |
| DISC-03 | Search near the wedding venue when location is available. |
| DISC-04 | Use current location with explicit browser permission.    |
| DISC-05 | Display relevant external business results.               |
| DISC-06 | Display available business ratings and review counts.     |
| DISC-07 | Display available contact and location information.       |
| DISC-08 | Open external directions or business listings.            |
| DISC-09 | Allow organizers to shortlist discovered vendors.         |
| DISC-10 | Handle unavailable services and empty search results.     |
| DISC-11 | Apply provider usage limits and required attribution.     |

## Proposed External Integration

Google Places API or a suitable equivalent.

## Search Examples

- Wedding photographers in Patna.
- Wedding venues in Delhi.
- Makeup artists near Jaipur.
- Caterers near the wedding venue.
- Decorators in Bengaluru.

## Business Rules

- Location permission must be optional.
- Organizers must be able to search another location independently of their current location.
- Search results originate from an external provider.
- The platform does not guarantee vendor availability or service quality.
- Provider-sourced information may only be stored and displayed in accordance with provider terms.
- Vendor shortlisting should retain permitted external references and organizer-entered information.
- Usage quotas must prevent uncontrolled operating costs.

## Acceptance Criteria

- Organizers can discover vendors using a manually selected location.
- Denying location permission does not prevent manual searches.
- Valid search results display required provider attribution.
- Provider failures do not interrupt other wedding modules.

---

# M12 — Guest Management

## Objective

Maintain a centralized guest list using a simple invitation-recipient and accompanying-family model.

## Guest Model

One guest record represents one primary invitation recipient and their accompanying guests.

Individual family members are not separately managed.

## Functional Requirements

| ID     | Requirement                                  |
| ------ | -------------------------------------------- |
| GST-01 | Add guest records manually.                  |
| GST-02 | Update guest information.                    |
| GST-03 | Delete guest records.                        |
| GST-04 | Import guest records through CSV.            |
| GST-05 | Export guest records.                        |
| GST-06 | Categorize guests.                           |
| GST-07 | Classify guests by family side.              |
| GST-08 | Assign invited wedding events.               |
| GST-09 | Configure allowed accompanying guest count.  |
| GST-10 | View invitation and RSVP statuses.           |
| GST-11 | Search and filter guests.                    |
| GST-12 | Update RSVP information on behalf of guests. |
| GST-13 | Display expected attendance statistics.      |

## Guest Information

| Field                       | Requirement                         |
| --------------------------- | ----------------------------------- |
| Primary recipient name      | Required                            |
| Email address               | Optional                            |
| Phone number                | Optional                            |
| Guest category              | Optional                            |
| Family side                 | Optional                            |
| Invited events              | Required before invitation issuance |
| Maximum accompanying guests | Configurable                        |
| Notes                       | Optional                            |

An email address is required when using email delivery but is not mandatory for creating a guest record.

## Guest Categories

- Relative.
- Friend.
- Colleague.
- Neighbor.
- Family friend.
- Other.
- Custom category.

## Family Side

- Partner one's side.
- Partner two's side.
- Mutual/shared.
- Unspecified.

These classifications are organizational labels and do not affect access permissions.

## CSV Import Requirements

- Provide a downloadable sample CSV template.
- Validate required fields.
- Preview records before importing.
- Identify possible duplicate recipients.
- Display invalid rows and validation errors.
- Allow valid records to be imported after confirmation.
- Report successful and failed imports.

## Business Rules

- A guest record belongs to one wedding.
- One invitation recipient may represent an entire family.
- Add Guest shows name, optional email and optional phone. Category, family side, companion allowance, invited events, message and notes belong under Additional details.
- Organizers can review possible matches by normalized name, phone or email, then add a separate guest. Each guest record has its own ID and link.
- Email addresses and phone numbers are not necessarily unique because families may share contact details.
- Potential duplicates should be identified without automatically merging distinct families.
- No individual family-member attendance tracking is required.
- Guest contact information must never appear publicly.

## Acceptance Criteria

- An organizer can add a recipient representing a family of four.
- Guests can be grouped and filtered.
- Guests can be added without email for manual link sharing.
- Guest exports contain only information belonging to the current wedding.

---

# M13 — Digital Invitations

## Objective

Allow organizers to generate, personalize and distribute digital wedding invitations.

## Functional Requirements

| ID     | Requirement                                           |
| ------ | ----------------------------------------------------- |
| INV-01 | Generate a unique invitation for a guest record.      |
| INV-02 | Generate an unpredictable personalized access link.   |
| INV-03 | Display guest-specific invitation content.            |
| INV-04 | Preview invitations before sending.                   |
| INV-05 | Send invitations through email.                       |
| INV-06 | Resend email invitations.                             |
| INV-07 | Copy personalized invitation links.                   |
| INV-08 | Share invitations manually through WhatsApp.          |
| INV-09 | Generate invitation QR codes.                         |
| INV-10 | Display invitation sending status.                    |
| INV-11 | Revoke invitation access.                             |
| INV-12 | Regenerate invitation access links.                   |
| INV-13 | Send invitations to selected eligible guests in bulk. |

## Invitation Content

- Couple's names.
- Personalized recipient greeting.
- Wedding date.
- Invited event information.
- Venue and directions.
- Wedding website access.
- RSVP action.
- Optional invitation message.

## Invitation Lifecycle

- Draft.
- Issued.
- Revoked.

## Email Delivery Status

Separate from invitation lifecycle:

- Not sent.
- Queued.
- Sent to email provider.
- Delivered, if confirmed by provider.
- Failed or bounced.

Manual link sharing must not be incorrectly represented as confirmed email delivery.

The roster shows link status, invitation email outcome and RSVP independently. The guest name opens Details. Use the row send action for email and the overflow menu for preview, link sharing, QR, delivery history, and link management.

## Business Rules

- Invitation links must be difficult to guess.
- A guest must not access another recipient's RSVP through their own invitation.
- Revoked links must stop granting access.
- Regenerated links must invalidate the previous link.
- Resending an invitation does not automatically reset RSVP information.
- Private event information must be restricted to authorized invitation recipients.
- Automated WhatsApp and SMS delivery are excluded.
- Invitation links must remain usable without registration.

## Acceptance Criteria

- Organizers can preview and email a personalized invitation.
- Guests can open the invitation without authentication.
- Guests only see the events associated with their invitation.
- Revoking an invitation prevents subsequent access.
- Failed email delivery does not invalidate the underlying invitation link.

---

# M14 — RSVP Management

## Objective

Collect attendance confirmations without requiring guest registration.

## Functional Requirements

| ID      | Requirement                                        |
| ------- | -------------------------------------------------- |
| RSVP-01 | Allow guests to accept invitations.                |
| RSVP-02 | Allow guests to decline invitations.               |
| RSVP-03 | Allow guests to specify additional guest count.    |
| RSVP-04 | Calculate total confirmed attendees.               |
| RSVP-05 | Allow guests to submit an optional message.        |
| RSVP-06 | Allow response modifications before the deadline.  |
| RSVP-07 | Display RSVP confirmation.                         |
| RSVP-08 | Configure a wedding-level RSVP deadline.           |
| RSVP-09 | Display accepted, declined and pending responses.  |
| RSVP-10 | Send manual email reminders to pending recipients. |
| RSVP-11 | Allow organizers to update responses manually.     |
| RSVP-12 | Display aggregate attendance statistics.           |

## RSVP Status

- Pending.
- Accepted.
- Declined.

## RSVP Flow

Guest RSVP remains login-free. Whoever holds a private invitation link can respond for its guest or family. Organizer invitations have separate email verification because they grant workspace access. Manual reminders are available from the guest menu and the RSVP responses bulk action, with recipient preview and a 24-hour repeat window after provider acceptance.

1. Guest opens their personalized invitation.
2. Guest views the wedding and invited event details.
3. Guest accepts or declines.
4. If accepted, guest selects accompanying guest count.
5. Guest optionally submits a message.
6. Guest confirms the response.
7. The system displays confirmation.
8. Organizer statistics reflect the response.

## Attendance Calculation

For an accepted invitation:

Total attendees = 1 primary recipient + additional guests.

Example:

| Recipient     | Additional Guests | Total |
| ------------- | ----------------: | ----: |
| Rajesh Sharma |                 3 |     4 |
| Priya Singh   |                 1 |     2 |
| Amit Verma    |                 0 |     1 |

Total confirmed attendees: 7.

## Business Rules

- One invitation has one active RSVP response.
- One response applies to all events included in the invitation.
- Additional guest count cannot exceed the configured allowance.
- Additional guests do not require approval.
- Declined invitations contribute zero confirmed attendees.
- Pending invitations contribute zero confirmed attendees. Draft, revoked, expired, and otherwise ineligible invitations are excluded from current attendance totals.
- Repeated submissions update the existing response rather than creating duplicates.
- Guests cannot modify responses after the configured deadline.
- Organizers may update responses after the deadline.
- Changing the invited event list after an RSVP requires a warning and explicit organizer handling.

## Acceptance Criteria

- A guest can accept an invitation with three accompanying guests.
- The confirmed attendance count increases by four.
- Changing the RSVP from accepted to declined removes those four attendees.
- Repeated submissions do not inflate attendance statistics.
- Invalid or revoked invitation links cannot submit RSVPs.

---

# M15 — Wedding Website Builder

## Objective

Enable couples to publish personalized wedding websites without technical knowledge.

## Website Builder Model

The product will use predefined templates with configurable content.

A drag-and-drop website editor is outside the initial scope.

## Initial Themes

| Theme             | Description                                               |
| ----------------- | --------------------------------------------------------- |
| Royal Traditional | Elegant Indian-inspired design with warm and gold accents |
| Floral Romance    | Romantic floral design with softer colors                 |
| Modern Minimal    | Clean and contemporary design                             |

## Functional Requirements

| ID      | Requirement                                                     |
| ------- | --------------------------------------------------------------- |
| SITE-01 | Create a website for the wedding.                               |
| SITE-02 | Select a predefined theme.                                      |
| SITE-03 | Customize supported colors.                                     |
| SITE-04 | Select predefined typography options.                           |
| SITE-05 | Configure cover photograph.                                     |
| SITE-06 | Update homepage content.                                        |
| SITE-07 | Display published wedding events.                               |
| SITE-08 | Display venue information and directions.                       |
| SITE-09 | Enable or disable optional sections.                            |
| SITE-10 | Configure a unique website URL slug.                            |
| SITE-11 | Preview website before publication.                             |
| SITE-12 | Publish and unpublish website.                                  |
| SITE-13 | Share website link.                                             |
| SITE-14 | Configure public or invitation-only visibility.                 |
| SITE-15 | Provide access to permitted gallery and livestream experiences. |

## Website Sections

### Homepage

- Couple's names.
- Wedding title.
- Wedding date.
- Hero photograph.
- Optional welcome message.
- Countdown when applicable.

### Wedding Events

- Event names.
- Event dates.
- Event times.
- Event descriptions.
- Venue information.
- Dress codes where configured.

### Optional Sections

- Short couple introduction.
- Authorized RSVP access.
- Authorized photo gallery access.
- Livestream.
- Organizer contact details explicitly selected for publication.

## Example URL

`makemymarriage.com/w/ananya-rahul`

The domain is illustrative and has not been confirmed as available or owned.

## Website Status

- Draft.
- Published.
- Unpublished.

## Visibility Modes

### Public

Visitors can access explicitly published wedding information through the website URL.

### Invitation-only

Visitors require a valid invitation or other specifically authorized access link.

## Business Rules

- Only one wedding website exists per wedding.
- Website slugs must be unique.
- Reserved or inappropriate slugs must be rejected.
- Internal planning information is never published.
- Invitation-specific information remains private regardless of website visibility.
- The public website must not allow arbitrary visitors to search for guest names or modify RSVPs.
- Gallery access must require separate authorization.
- Publishing must be an explicit organizer action.
- Newly created private events must not become publicly visible automatically.

## Acceptance Criteria

- An organizer can select and preview any available theme.
- The published website displays the selected theme.
- Website information is responsive across devices.
- Unpublished websites are inaccessible to ordinary visitors.
- Invitation-only websites reject unauthorized access.
- Changing a theme does not delete wedding website content.

---

# M16 — Wedding Photo Gallery

## Objective

Enable organizers and guests to collect, organize and share wedding photographs privately.

## Functional Requirements

| ID     | Requirement                                   |
| ------ | --------------------------------------------- |
| GAL-01 | Create photo albums.                          |
| GAL-02 | Update and delete albums.                     |
| GAL-03 | Associate albums with wedding events.         |
| GAL-04 | Upload multiple photographs.                  |
| GAL-05 | Browse albums and photographs.                |
| GAL-06 | Set album cover photographs.                  |
| GAL-07 | Delete individual photographs.                |
| GAL-08 | Download authorized photographs.              |
| GAL-09 | Generate one shared private gallery link per wedding.        |
| GAL-10 | Generate gallery QR codes.                    |
| GAL-11 | Enable or disable guest photo uploads.        |
| GAL-12 | Allow authorized guest uploads without login. |
| GAL-13 | Show guest uploads after technical validation. |
| GAL-14 | Let organizers remove photos or disable uploads. |
| GAL-15 | Display media storage usage.                  |
| GAL-16 | Revoke or rotate the shared gallery link.    |
| GAL-17 | Enforce upload and storage limits.            |

## Album Information

- Album name.
- Description.
- Associated event.
- Cover photograph.
- Guest visibility.
- Guest upload permission.
- Creation date.

## Photo Information

- Original filename.
- Media reference.
- Album.
- File type.
- File size.
- Upload source.
- Upload processing status.
- Upload timestamp.

## Photo Status

- Uploading.
- Processing.
- Available.
- Failed.
- Deleted.

Photos become available after technical validation and processing. Organizers can remove available photos and disable guest uploads.

## Guest Photo Sharing Flow

1. Organizer creates or selects a photo album.
2. Organizer enables guest access and uploads.
3. Organizer generates a gallery access link or QR code.
4. Guest opens the link or scans the QR code.
5. Guest views authorized photographs.
6. Guest selects and uploads photographs.
7. Uploaded photos undergo technical validation and processing.
8. Available photos appear automatically for authorized guests.

## Gallery Access Rules

- Galleries are private by default.
- Public wedding website access does not automatically grant gallery access.
- The separate shared gallery link grants viewing or viewing and uploading according to current wedding and album settings.
- Shared QR codes act as shareable access credentials.
- Gallery access may be disabled or revoked.
- Guests cannot manage albums or delete other users' photographs.
- Only available photographs are visible to guests.

## Upload Requirements

- Support common image formats such as JPEG, PNG and WebP.
- Validate actual file content and file size.
- Reject unsupported or unsafe uploads.
- Generate optimized gallery previews.
- Provide upload progress.
- Provide clear failed-upload messages.
- Support retrying failed uploads.
- Enforce per-wedding storage quotas.
- Remove unnecessary sensitive image metadata from guest-visible images where practical.

## Out of Scope

- Guest video uploads.
- Native video hosting.
- Facial recognition.
- AI photo categorization.
- Automated duplicate detection.
- Advanced professional photography delivery workflows.

## Acceptance Criteria

- Organizers can create albums and upload photographs.
- Guests can upload authorized photographs without registration.
- Guest uploads become visible only after technical validation and processing.
- Guests cannot access private photographs using unauthorized links.
- Revoking a gallery link prevents subsequent authorized access through that link.
- Uploads exceeding permitted limits are rejected safely.

---

# M17 — Livestream Management

## Objective

Allow remote guests to watch wedding celebrations through an embedded external livestream.

## Functional Requirements

| ID      | Requirement                                                         |
| ------- | ------------------------------------------------------------------- |
| LIVE-01 | Configure a YouTube livestream URL.                                 |
| LIVE-02 | Associate a livestream with a wedding event.                        |
| LIVE-03 | Configure livestream title.                                         |
| LIVE-04 | Display scheduled livestream date and time.                         |
| LIVE-05 | Enable or disable livestream visibility.                            |
| LIVE-06 | Embed a supported YouTube player.                                   |
| LIVE-07 | Provide an external YouTube viewing link.                           |
| LIVE-08 | Replace the livestream URL with a recording.                        |
| LIVE-09 | Display appropriate fallback messages when playback is unavailable. |

## Livestream Information

- Title.
- Associated event.
- YouTube video or livestream URL.
- Scheduled start time.
- Visibility.
- Optional description.

## Business Rules

- Actual video broadcasting is handled by YouTube.
- Only supported YouTube URLs are accepted.
- Arbitrary iframe HTML is not accepted.
- The livestream must be configured to permit the intended viewing experience.
- The product does not guarantee YouTube availability.
- An unlisted YouTube stream is not equivalent to a fully private stream.
- Livestream visibility inside Make My Marriage does not prevent external redistribution of the underlying YouTube URL.

## Acceptance Criteria

- Organizers can configure a valid YouTube livestream.
- The player appears on authorized guest-facing pages.
- Invalid URLs are rejected.
- Guests can open the livestream directly in YouTube when embedding is unavailable.
- Disabling the livestream removes it from the relevant guest-facing pages.

---

# M18 — Email Communication

## Objective

Support essential communication without introducing an in-app notification system.

## Supported Email Types

| Email                       | Recipient |
| --------------------------- | --------- |
| Password reset              | Organizer |
| Organizer invitation        | Organizer |
| Organizer invitation resend | Organizer |
| Wedding invitation          | Guest     |
| Wedding invitation resend   | Guest     |
| RSVP reminder               | Guest     |
| RSVP confirmation (deferred) | Guest     |

## Functional Requirements

| ID      | Requirement                                                 |
| ------- | ----------------------------------------------------------- |
| MAIL-01 | Send secure mailbox credentials for supported account and organizer invitation flows. |
| MAIL-02 | Send password recovery emails.                              |
| MAIL-03 | Send organizer invitations.                                 |
| MAIL-04 | Send personalized wedding invitations.                      |
| MAIL-05 | Send manual RSVP reminders.                                 |
| MAIL-06 | Deferred: send RSVP confirmation emails when an email address exists. Milestone 3 displays confirmation on the guest page. |
| MAIL-07 | Display communication delivery status where available.      |
| MAIL-08 | Retry eligible temporary sending failures.                  |
| MAIL-09 | Enforce email sending limits.                               |
| MAIL-10 | Prevent duplicate or accidental repeated sends.             |

## Business Rules

- Invitations and reminders require a valid recipient email.
- RSVP reminders are manually initiated by organizers.
- Scheduled automated RSVP reminders are deferred.
- Sending failures must be visible to organizers.
- Permanent delivery failures should not be retried indefinitely.
- Wedding invitation messages must not expose other guests' contact information.
- Email limits must protect against abuse and uncontrolled costs.
- Guests who opt out of optional reminders must not receive further optional reminders.

## Acceptance Criteria

- An eligible organizer can receive recovery email and an invited organizer can receive an emailed joining credential.
- An organizer can send an invitation to a guest.
- An organizer can send reminders to pending recipients.
- Accepted or declined invitations are excluded from pending-recipient reminders.
- Failed sending attempts display actionable feedback.

---

# M19 — Reports and Exports

## Objective

Allow organizers to extract important wedding information for external sharing and offline reference.

## Functional Requirements

| ID     | Requirement                                  |
| ------ | -------------------------------------------- |
| REP-01 | Export complete guest lists.                 |
| REP-02 | Export confirmed guest lists.                |
| REP-03 | Export RSVP summaries.                       |
| REP-04 | Export expense records.                      |
| REP-05 | Export vendor contact lists.                 |
| REP-06 | Provide a printable event schedule.          |
| REP-07 | Apply relevant filters to supported exports. |

## Export Formats

- CSV.
- Printer-friendly webpage.
- Browser-based PDF printing where appropriate.

A dedicated advanced PDF report generation system is not required.

## Business Rules

- Reports must contain information from the current wedding only.
- Exported totals must match displayed application data.
- Guests cannot export private organizer records.
- CSV output must protect against spreadsheet formula injection.
- Guest contact details should only be included when needed.

## Acceptance Criteria

- Organizers can download guest and expense records.
- Confirmed guest exports include correct attendee counts.
- Exported expenses match application totals.
- Event schedules can be printed clearly.

---

# M20 — Settings and Privacy

## Objective

Provide centralized controls for personal accounts, wedding preferences and guest access.

## Settings Sections

### Account Settings

- Personal information.
- Profile photograph.
- Password management.
- Account deletion.

### Wedding Settings

- Wedding information.
- Wedding date.
- Wedding timezone.
- Wedding completion.
- Wedding deletion.

### Website Settings

- Website slug.
- Theme.
- Publishing status.
- Visibility.

### Guest Settings

- RSVP deadline.
- Default accompanying guest allowance.
- Invitation access management.

### Gallery Settings

- Shared gallery link.
- Guest upload permissions.
- Storage usage.
- Upload limits and the ability to disable guest uploads.

## Functional Requirements

| ID     | Requirement                           |
| ------ | ------------------------------------- |
| SET-01 | Manage personal account preferences.  |
| SET-02 | Manage wedding preferences.           |
| SET-03 | Manage guest access settings.         |
| SET-04 | Manage website visibility.            |
| SET-05 | Manage gallery access and uploads.    |
| SET-06 | Allow an Admin to mark the wedding completed.            |
| SET-07 | Provide approved individual report exports. |
| SET-08 | Initiate authorized account deletion. |
| SET-09 | Initiate authorized wedding deletion. |

## Business Rules

- Personal account settings can only be changed by the account holder.
- Per-device session management and a single aggregate wedding-data archive are outside V1. Individual reports and exports remain available.
- Wedding-level destructive operations require Admin authorization.
- Sensitive operations require explicit confirmation and appropriate reauthentication.
- Deleting a wedding revokes its invitation and gallery access links.
- Data deletion must follow the documented retention and backup policy.

## Acceptance Criteria

- Users can update their personal profiles independently.
- Organizers can manage relevant wedding settings.
- Managers cannot delete the wedding workspace.
- Revoked guest access cannot be restored by reopening an old link.

---

# M21 — Platform Administration

## Objective

Provide minimum operational controls required to run a publicly accessible product.

## Functional Requirements

| ID          | Requirement                                                         |
| ----------- | ------------------------------------------------------------------- |
| PLATFORM-01 | View registered account summaries.                                  |
| PLATFORM-02 | View wedding workspace summaries.                                   |
| PLATFORM-03 | Monitor storage usage.                                              |
| PLATFORM-04 | Monitor email and vendor discovery usage.                           |
| PLATFORM-05 | Suspend or restore accounts.                                        |
| PLATFORM-06 | Suspend or restore weddings.                                        |
| PLATFORM-07 | Handle abuse reports and support requests.                          |
| PLATFORM-08 | Configure operational usage limits.                                 |
| PLATFORM-09 | Restrict platform administration to authorized internal identities. |

## Business Rules

- Wedding Admin permissions do not grant platform administration access.
- Administrative actions must be restricted and traceable.
- Internal operators should access private information only when necessary and authorized.
- Wedding suspension blocks new access, sends, and uploads. It invalidates outstanding organizer invitations, guest invitations, and the shared gallery credential. Restoring the wedding requires explicit reissue or rotation to reactivate those flows.
- Minimal operational tooling is sufficient initially.

An extensive business analytics or enterprise administration dashboard is not required.

---

# 10. Application Information Architecture

## 10.1 Public Application

- Home
- Features
- Templates
- Pricing / Beta
- About
- Contact
- FAQ
- Login
- Register
- Forgot Password
- Reset Password
- Privacy Policy
- Terms and Conditions

## 10.2 Organizer Dashboard

### Overview

- Dashboard
- Wedding Events
- Calendar

### Wedding Planning

- Tasks & Checklists
- Expenses
- My Vendors
- Discover Vendors

### Guest Management

- Guests
- Invitations & RSVP

### Wedding Experience

- Wedding Website
- Photo Gallery
- Livestream

### Management

- Organizers
- Reports
- Settings

## 10.3 Guest-Facing Experience

- Published wedding website.
- Personalized wedding invitation.
- RSVP form.
- RSVP confirmation.
- Authorized event information.
- Private photo gallery.
- Photo upload page.
- Livestream page.

## 10.4 Internal Platform Administration

- Account management.
- Wedding management.
- Operational usage.
- Abuse and support management.
- Platform settings.

---

# 11. Core User Journeys

## 11.1 Create a Wedding

1. Visitor opens the public website.
2. Visitor creates an organizer account.
3. Organizer creates a wedding workspace and provides wedding information.
4. Organizer receives Admin access and enters the dashboard.
5. Organizer invites their partner or family members.
6. Collaborative planning begins.

## 11.2 Join an Existing Wedding

1. Admin enters the organizer's email.
2. Admin selects the appropriate role.
3. System sends an organizer invitation.
4. Recipient opens the invitation.
5. Recipient signs in or creates an account.
6. Recipient verifies the intended email identity.
7. Recipient accepts the invitation.
8. Recipient accesses the shared wedding dashboard.

## 11.3 Plan a Wedding Event

1. Organizer opens Wedding Events.
2. Organizer creates a ceremony.
3. Organizer configures its schedule and venue.
4. Organizer assigns relevant tasks.
5. Organizer associates relevant vendors.
6. Organizer records associated expenses.
7. Organizer configures guest visibility.
8. Event appears in the dashboard and calendar.

## 11.4 Record a Wedding Expense

1. Organizer opens Expenses.
2. Organizer selects Add Expense.
3. Organizer enters amount and expense details.
4. Organizer optionally selects an event or vendor.
5. Organizer optionally uploads a receipt.
6. Organizer saves the expense.
7. Expense summaries and dashboard totals update.

## 11.5 Discover and Manage a Vendor

1. Organizer opens Discover Vendors.
2. Organizer selects a service category.
3. Organizer enters a locality or wedding venue.
4. System displays provider search results.
5. Organizer reviews available information.
6. Organizer shortlists a vendor.
7. Organizer adds permitted details to My Vendors.
8. Organizer contacts the vendor externally.
9. Organizer updates the vendor's booking status.

## 11.6 Invite a Guest

1. Organizer creates a guest record.
2. Organizer selects invited events.
3. Organizer configures accompanying guest allowance.
4. System generates a personalized invitation.
5. Organizer previews the invitation.
6. Organizer sends it through email or manually shares the link.
7. Guest receives access to the invitation.

## 11.7 Guest RSVP

1. Guest opens the personalized invitation.
2. Guest reviews invited events.
3. Guest accepts or declines.
4. Guest selects accompanying guest count if attending.
5. Guest submits the response.
6. System displays confirmation.
7. Organizer statistics update.

## 11.8 Publish Wedding Website

1. Organizer opens Wedding Website.
2. Organizer selects a theme.
3. Organizer configures website content.
4. Organizer selects visible events and sections.
5. Organizer configures privacy.
6. Organizer previews the website.
7. Organizer publishes the website.
8. Organizer shares the website link.

## 11.9 Collect Guest Photos

1. Organizer creates a wedding album.
2. Organizer enables guest uploads.
3. Organizer generates a gallery QR code.
4. Guest scans the QR code.
5. Guest selects photographs.
6. Guest uploads photographs.
7. The app validates and processes the uploaded photos.
8. Available photos appear in the gallery automatically.

## 11.10 Complete the Wedding

1. Organizer reviews remaining wedding activities.
2. A wedding Admin marks it as completed.
3. Completed status appears in the dashboard.
4. Organizers retain access to wedding information.
5. Organizers manage gallery access and retention.
6. Organizers export important records if needed.
7. Guests continue to access authorized memories according to enabled access and retention policies.

---

# 12. Conceptual Product Entities

This section defines the business concepts required by the product. It does not define the physical database schema.

| Entity                  | Purpose                              |
| ----------------------- | ------------------------------------ |
| User                    | Authenticated organizer account      |
| Wedding                 | Central wedding workspace            |
| Wedding Membership      | Association between user and wedding |
| Organizer Invitation    | Invitation to join the workspace     |
| Wedding Event           | Ceremony or wedding activity         |
| Task                    | Wedding preparation responsibility   |
| Checklist Template      | Reusable task suggestions            |
| Expense                 | Record of actual money spent         |
| Expense Category        | Classification of spending           |
| Vendor                  | Wedding service provider             |
| Vendor Category         | Classification of vendor services    |
| Guest                   | Primary invitation recipient         |
| Guest Invitation        | Personalized invitation and access   |
| RSVP                    | Attendance response                  |
| Wedding Website         | Website content and configuration    |
| Website Theme           | Predefined visual template           |
| Album                   | Collection of wedding photographs    |
| Photo                   | Individual uploaded photograph       |
| Gallery Access Link     | Authorized gallery access            |
| Livestream              | External video broadcast reference   |
| Email Delivery          | Communication delivery record        |
| Usage Record            | Operational resource consumption     |
| Platform Administration | Internal operational permissions     |

## Core Relationships

- A Wedding has multiple Wedding Memberships.
- A User has at most one active Wedding Membership.
- A Wedding has multiple Events.
- A Wedding has multiple Tasks.
- A Wedding has multiple Expenses.
- A Wedding has multiple Vendors.
- A Vendor may serve multiple Events.
- A Wedding has multiple Guests.
- A Guest may be invited to multiple Events.
- A Guest has one current invitation access configuration.
- A Guest has at most one current RSVP response.
- A Wedding has one Wedding Website.
- A Wedding Website uses one selected Theme.
- A Wedding has multiple Albums.
- An Album has multiple Photos.
- An Album may be associated with an Event.
- An Event may have a configured Livestream.
- A Wedding may have one current shared Gallery Access Link.

---

# 13. Cross-Module Business Rules

## 13.1 Wedding Data Isolation

All private data must be associated with and accessible only through the correct wedding workspace.

## 13.2 Shared Organizer Access

All organizers share regular planning information regardless of their relationship to the couple.

## 13.3 Guest Access Separation

Guest links provide narrowly scoped access and do not grant access to organizer functionality.

## 13.4 Data Consistency

Dashboard statistics, reports and detailed module views must represent the same underlying information.

## 13.5 Dependency Handling

Deleting a record must not silently destroy unrelated or historically significant information.

Examples:

- Deleting a vendor preserves associated expenses.
- Deleting an event preserves financial records.
- Removing a Manager preserves their completed work.
- Deleting a guest revokes their invitation access.
- Regenerating invitation access does not delete their RSVP.

## 13.6 Date and Time Management

- Wedding schedules use the wedding timezone.
- Asia/Kolkata is the initial default.
- Events may span multiple days.
- Date changes must be reflected consistently.
- Date-dependent features must handle unconfirmed dates.

## 13.7 Financial Integrity

- Store and calculate monetary amounts accurately.
- Do not count vendor agreed costs as expenses.
- All financial summaries derive from actual expense records.
- No financial transactions are processed through the application.

## 13.8 Invitation Integrity

- Each guest has one current personalized invitation access configuration.
- Guest responses cannot overwrite another guest's response.
- Revoked credentials must no longer grant access.

## 13.9 Media Integrity

- Only approved and authorized media is visible to guests.
- Storage limits apply at wedding level.
- Removing gallery access does not automatically delete stored photographs.

---

# 14. Status Definitions

| Entity               | Supported Statuses                                      |
| -------------------- | ------------------------------------------------------- |
| Account              | Active, Suspended, Deleting                  |
| Wedding              | Planning, Completed                                     |
| Organizer Invitation | Pending, Accepted, Expired, Cancelled                   |
| Wedding Membership   | Active, Removed, Left                                   |
| Event                | Draft, Scheduled, Completed, Cancelled                  |
| Task                 | Pending, In Progress, Completed                         |
| Vendor               | Shortlisted, Contacted, Confirmed, Completed, Cancelled |
| Guest Invitation     | Draft, Issued, Revoked                                  |
| RSVP                 | Pending, Accepted, Declined                             |
| Website              | Draft, Published, Unpublished                           |
| Photo                | Pending Review, Approved, Rejected                      |
| Email Delivery       | Queued, Sent, Delivered, Failed, Bounced                |

Delivery states requiring external confirmation must only be displayed when the provider supplies reliable corresponding information.

---

# 15. UI/UX Requirements

## 15.1 Design Principles

The application should feel:

- Modern.
- Premium.
- Elegant.
- Trustworthy.
- Warm and celebratory.
- Easy to understand.
- Consistent.
- Accessible.

The organizer dashboard should prioritize productivity and readability.

Guest-facing websites should prioritize visual storytelling, wedding aesthetics and ease of interaction.

## 15.2 Responsive Design

All major functionality must support:

- Mobile phones.
- Tablets.
- Laptops.
- Desktop monitors.

Mobile users should not need desktop access to complete core tasks.

## 15.3 Dashboard Layout

Desktop:

- Sidebar navigation.
- Top navigation.
- Main content area.
- Summary cards.
- Module-specific actions.

Mobile:

- Compact navigation.
- Responsive data cards.
- Mobile-friendly forms.
- Touch-accessible controls.
- Clear primary actions.

## 15.4 Common Interface States

Every applicable module must provide:

- Loading states.
- Empty states.
- Success feedback.
- Error messages.
- Validation messages.
- Disabled states.
- Confirmation dialogs.
- Retry options.
- Permission-denied states.

## 15.5 Form Requirements

- Clearly labeled fields.
- Required-field indicators.
- Contextual validation.
- Appropriate input types.
- Prevention of duplicate submissions.
- Clear save and cancel actions.
- Preservation of unsaved form values after recoverable failures.
- Confirmation before losing significant unsaved changes.

## 15.6 Accessibility

Target WCAG 2.2 AA accessibility where applicable.

Requirements include:

- Keyboard navigation.
- Visible focus indicators.
- Appropriate text contrast.
- Semantic headings.
- Accessible form labels.
- Screen-reader-friendly controls.
- Alternative text for meaningful images.
- Reduced-motion support.
- Touch-friendly interactions.
- Information not conveyed through color alone.

## 15.7 Guest Experience

The guest-facing experience must:

- Never require mandatory registration.
- Work well on mobile browsers.
- Load efficiently over mobile connections.
- Support straightforward RSVP submission.
- Provide clear venue directions.
- Provide convenient photo browsing and uploading.
- Avoid exposing internal organizer functionality.

---

# 16. Non-Functional Requirements

## 16.1 Security

| ID     | Requirement                                                  |
| ------ | ------------------------------------------------------------ |
| SEC-01 | Enforce wedding-level data isolation.                        |
| SEC-02 | Validate authorization for every protected operation.        |
| SEC-03 | Protect stored account credentials.                          |
| SEC-04 | Use secure authenticated sessions.                           |
| SEC-05 | Use HTTPS for production communication.                      |
| SEC-06 | Validate and sanitize user-provided input.                   |
| SEC-07 | Prevent unauthorized cross-wedding access.                   |
| SEC-08 | Apply rate limits to sensitive operations.                   |
| SEC-09 | Protect invitation and gallery access credentials.           |
| SEC-10 | Validate and restrict uploaded files.                        |
| SEC-11 | Protect against common web application vulnerabilities.      |
| SEC-12 | Prevent sensitive credentials from appearing in public logs. |
| SEC-13 | Restrict access to internal administration.                  |
| SEC-14 | Maintain security-relevant operational records.              |

User-facing activity logs are excluded, but essential security and operational logging remains mandatory.

## 16.2 Performance

Initial engineering targets under representative test conditions:

| Metric                    | Target                                                        |
| ------------------------- | ------------------------------------------------------------- |
| Largest Contentful Paint  | 2.5 seconds or less at the 75th percentile                    |
| Interaction to Next Paint | 200 ms or less at the 75th percentile                         |
| Cumulative Layout Shift   | 0.1 or less at the 75th percentile                            |
| Core organizer operations | Preferably below 1 second, excluding external provider delays |
| Large record collections  | Paginated or incrementally loaded                             |
| Gallery browsing          | Optimized thumbnails and lazy loading                         |
| Photo uploads             | Progress indicators and recoverable failures                  |

These are proposed performance targets rather than guaranteed production measurements.

## 16.3 Reliability

- Failed operations must not leave inconsistent records.
- Duplicate submissions must not create unintended duplicate data.
- Email failures must not prevent wedding planning.
- Vendor discovery failures must not prevent vendor management.
- YouTube failures must not prevent wedding website access.
- Media upload failures must not corrupt existing albums.
- The system must support data backup and recovery.
- Critical operational errors must be monitored.

## 16.4 Scalability

The initial product should support multiple independent wedding workspaces.

Scalability requirements include:

- Efficient handling of guest lists.
- Efficient handling of large expense and task collections.
- Paginated galleries.
- Incremental media loading.
- Controlled bulk email operations.
- Controlled third-party API usage.
- The ability to increase capacity without redesigning fundamental business relationships.

No specific production concurrency or traffic guarantee is assumed before load testing.

## 16.5 Availability

- Target 99.5% monthly availability during the initial public beta.
- Monitor availability of essential application functionality.
- Provide maintenance and incident communication where appropriate.
- Do not claim availability guarantees before operational validation.

## 16.6 Maintainability

- Maintain clear separation between product modules.
- Document important business rules.
- Keep environments isolated.
- Support reproducible deployments.
- Maintain automated tests for critical workflows.
- Avoid unnecessary infrastructure complexity.
- Maintain secure dependency and configuration management.

## 16.7 Progressive Web Application

- Provide an installable application experience on supported browsers.
- Provide appropriate application icons and metadata.
- Support responsive layouts.
- Provide a helpful offline or connection-error state.
- Avoid storing private guest or financial information insecurely in offline caches.

Full offline editing and background synchronization are outside scope.

## 16.8 Browser Compatibility

Support current mainstream versions of:

- Google Chrome.
- Microsoft Edge.
- Mozilla Firefox.
- Apple Safari.
- Chrome for Android.
- Safari for iOS.

---

# 17. Privacy and Data Protection

Make My Marriage handles potentially sensitive family information, financial records, contact information and personal photographs.

## Requirements

- Collect only necessary information.
- Explain data collection and usage transparently.
- Restrict guest contact information to authorized organizers.
- Keep financial records inaccessible to guests.
- Keep photo galleries private by default.
- Provide revocable guest access links.
- Provide account and wedding deletion mechanisms.
- Define media and backup retention policies.
- Provide appropriate data export mechanisms.
- Provide a method for reporting abusive or unauthorized content.
- Avoid exposing unnecessary photo metadata.
- Protect private information in application logs and operational metrics.
- Conduct an applicable Indian data protection and legal compliance review before public launch.

## Shared Link Limitations

Personalized invitations and private gallery links provide access through possession of a valid credential.

Anyone receiving a forwarded valid link may gain its authorized access.

The product must explain this limitation and allow organizers to revoke or regenerate links.

A login-free design cannot guarantee the identity of every guest accessing a forwarded link.

---

# 18. Third-Party Integrations

| Integration            | Purpose                                                                | Initial Scope          |
| ---------------------- | ---------------------------------------------------------------------- | ---------------------- |
| Email provider         | Account emails, organizer invitations, guest invitations and reminders | Required               |
| Places API provider    | Nearby vendor discovery                                                | Required for discovery |
| Google Maps links      | Venue and vendor directions                                            | Required               |
| Media storage provider | Photo and receipt storage                                              | Required               |
| YouTube                | Livestream embedding                                                   | Required               |
| WhatsApp sharing       | Manual invitation sharing                                              | Required               |
| QR code generation     | Invitation and gallery access                                          | Required               |
| Payment gateway        | Commercial product payments                                            | Future                 |
| WhatsApp Business API  | Automated messaging                                                    | Future                 |
| SMS provider           | Automated SMS communication                                            | Future                 |
| AI services            | Intelligent wedding assistance                                         | Future                 |

Specific service providers, implementation libraries and infrastructure plans will be selected in the technical design phase.

## Integration Principles

- External service failures must degrade gracefully.
- Usage-dependent integrations must have configurable limits.
- Provider terms and attribution requirements must be followed.
- Credentials must remain protected.
- Sensitive guest information must not be sent to external providers unnecessarily.
- The product must not promise functionality outside the application's control.

---

# 19. Operational Limits

The following are proposed starting configurations for beta testing.

They are not final commercial entitlements.

| Resource                                 |  Proposed Initial Limit |
| ---------------------------------------- | ----------------------: |
| Weddings per organizer account           |                       1 |
| Organizers per wedding                   |                      10 |
| Wedding events                           |                      30 |
| Tasks                                    |                     500 |
| Guest invitation records                 |                     500 |
| Vendor records                           |                     100 |
| Expense records                          |                   1,000 |
| Photo albums                             |                      30 |
| Media storage                            |        2 GB per wedding |
| Maximum photo size                       |                   15 MB |
| Photos per upload batch                  |                      20 |
| Maximum additional guests per invitation |                      20 |
| Default additional guest allowance       |                       5 |
| Wedding invitation and reminder emails   | 500 per wedding per day |
| Vendor discovery searches                |  30 per wedding per day |
| Organizer invitation validity            |                  7 days |

## Requirements

- Limits should be configurable without modifying product business logic.
- Display storage usage to organizers.
- Inform users when approaching relevant limits.
- Reject operations exceeding limits with clear explanations.
- Apply additional account-level and platform-level abuse protection.
- Review limits using real infrastructure costs and beta usage.
- Define gallery access and media retention durations before public release.

The objective is to protect infrastructure sustainability while preserving a useful wedding planning experience.

---

# 20. Operational Metrics and Beta Evaluation

Use basic application logs, built-in provider metrics, and qualitative beta feedback. Monitor application errors and availability, email outcomes, upload failures, storage use, provider costs, and support requests. Product analytics and individual behavioral tracking are outside V1.

## 20.1 Proposed Beta Success Criteria

| Metric                                       | Initial Validation Target                                    |
| -------------------------------------------- | ------------------------------------------------------------ |
| Weddings participating in beta               | 10–20                                                        |
| Active planning duration                     | At least 2 weeks for participating weddings where practical  |
| Wedding activation rate                      | 60% or higher                                                |
| RSVP response rate                           | 50% or higher among participating weddings using invitations |
| Critical cross-wedding data exposure defects | Zero                                                         |
| Successful valid photo uploads               | 95% or higher under supported conditions                     |
| Willingness-to-pay feedback                  | Qualitative interviews with beta organizers                  |

These are validation targets, not market forecasts or established performance benchmarks.

---

# 21. Business Model and Monetization

## 21.1 Initial Launch

The initial product will launch as a free beta.

Objectives:

- Validate actual user needs.
- Understand feature adoption.
- Observe wedding planning behavior.
- Identify usability problems.
- Estimate operational costs.
- Collect customer feedback.
- Evaluate willingness to pay.

## 21.2 Future Monetization

The preferred business model is one-time payment per wedding.

Potential paid entitlements may include:

- Increased photo storage.
- Extended gallery availability.
- Premium wedding website themes.
- Increased email communication allowance.
- Automated WhatsApp reminders.
- Additional organizer capacity.
- Custom wedding website domains.
- Extended access to completed weddings.

## 21.3 Monetization Principles

- Pricing should be based on actual costs and customer research.
- Core functionality should remain understandable without complex subscription tiers.
- Storage and communication entitlements must be transparent.
- Payment processing for wedding vendors is excluded.
- Product payment integration is deferred until commercial validation.

---

# 22. Feature Prioritization

## P0 — Essential Product Requirements

Must be available in the complete public beta:

- Authentication, account recovery, and secure organizer invitation acceptance.
- Wedding workspace.
- Admin and Manager roles.
- Organizer invitation management.
- Dashboard.
- Wedding events.
- Tasks and checklists.
- Expense tracking.
- Basic vendor management.
- Guest management.
- Personalized invitations.
- Email invitation delivery.
- Login-free RSVP.
- Manual WhatsApp sharing.
- Wedding website publishing.
- Private photo galleries.
- Guest uploads with technical validation and organizer removal controls.
- Essential access and privacy controls.
- Minimal platform operational controls.

## P1 — Approved Supporting Features

Included in the intended v1.0 scope, implemented after the essential workflows:

- Wedding calendar.
- Vendor discovery.
- Multiple website themes.
- CSV imports and exports.
- Expense receipt attachments.
- Wedding checklist templates.
- QR code generation.
- Manual RSVP email reminders.
- YouTube livestream embedding.
- PWA installation.
- Reports and printable schedules.

P1 features are part of the approved first major version, although early internal testing can begin before all P1 functionality is completed.

## P2 — Future Features

- Automated email reminder scheduling.
- Automated WhatsApp communication.
- SMS reminders.
- Product payment gateway.
- Custom domains.
- Additional premium themes.
- Regional language support.
- Multiple weddings per account.
- Professional wedding planner accounts.
- AI-powered wedding assistance.
- Advanced media organization.
- Native mobile applications.
- International expansion.

---

# 23. Development and Release Roadmap

The roadmap defines feature dependency and implementation sequence, rather than a guaranteed delivery timeline.

## Milestone 1 — Product Foundation

Deliverables:

- Public landing website.
- Authentication.
- Account recovery.
- Wedding onboarding.
- Wedding workspace.
- Admin and Manager authorization.
- Organizer management.
- Dashboard foundation.

Exit Criteria:

Multiple authenticated organizers can securely create or join the same wedding workspace.

## Milestone 2 — Wedding Planning

Deliverables:

- Wedding event management.
- Task management.
- Checklist templates.
- Wedding calendar.
- Expense tracking.
- Vendor management.
- Dashboard statistics.

Exit Criteria:

Organizers can independently manage their wedding preparation and spending.

## Milestone 3 — Guest Management

Deliverables:

- Guest records.
- CSV import.
- Event assignments.
- Personalized invitation links.
- Email invitations.
- Manual WhatsApp sharing.
- RSVP submission.
- RSVP statistics.
- Manual email reminders.

Exit Criteria:

A guest can receive an invitation, respond without registration and update organizer attendance statistics.

## Milestone 4 — Wedding Website

Deliverables:

- Template selection.
- Website customization.
- Preview.
- Publishing.
- Website visibility controls.
- Event information.
- YouTube livestream embedding.

Exit Criteria:

An organizer can publish a complete, responsive wedding website with the selected theme and appropriate privacy controls.

## Milestone 5 — Wedding Memories

Deliverables:

- Photo albums.
- Organizer uploads.
- Private gallery access.
- Guest photo uploads.
- QR code generation.
- Technical photo validation and automatic publication.
- Photo downloads.
- Storage limits.

Exit Criteria:

An invited guest can securely upload and access validated wedding photographs without creating an account.

## Milestone 6 — Public Beta Readiness

Deliverables:

- Vendor discovery.
- Reports and exports.
- PWA installation support.
- Platform administration.
- Operational monitoring.
- Usage limits.
- Privacy and legal documentation.
- Backup and recovery validation.
- End-to-end testing.
- Deployment and support readiness.

Exit Criteria:

The application is suitable for controlled public beta testing with actual wedding organizers.

Security, privacy and testing are continuous requirements across all milestones rather than activities postponed until the final milestone.

---

# 24. Testing Requirements

## 24.1 Functional Testing

Verify:

- Registration and authentication.
- Password recovery.
- Wedding creation.
- Organizer invitation acceptance.
- Role authorization.
- Event management.
- Task management.
- Expense calculations.
- Vendor records.
- Guest imports.
- Invitations.
- RSVP calculations.
- Website publishing.
- Photo uploads.
- Gallery access.
- Livestream configuration.
- Reports and exports.

## 24.2 Authorization Testing

Critical test scenarios:

| Scenario                                       | Expected Result                |
| ---------------------------------------------- | ------------------------------ |
| Manager attempts to remove an organizer        | Denied                         |
| Guest attempts dashboard access                | Denied                         |
| Organizer accesses another wedding's records   | Denied                         |
| Removed Manager reuses existing session        | Wedding access denied          |
| Guest submits RSVP for another invitation      | Denied                         |
| Revoked invitation link is reopened            | Access denied                  |
| Invalid gallery token is submitted             | Access denied                  |
| Guest attempts to approve a photo              | Denied                         |
| Ownership conflict attempts workspace access   | Denied pending secure resolution |
| Wedding Admin attempts platform administration | Denied                         |
| Last Admin attempts to leave                   | Blocked or requires resolution |

## 24.3 Data Integrity Testing

| Scenario                       | Expected Result                          |
| ------------------------------ | ---------------------------------------- |
| Vendor cost is added           | Expense total remains unchanged          |
| Expense is added               | Expense total increases accurately       |
| Expense is deleted             | Expense total decreases accurately       |
| Guest accepts with +3          | Four attendees are confirmed             |
| Guest changes RSVP to declined | Confirmed attendance decreases correctly |
| RSVP is submitted repeatedly   | No duplicated attendance                 |
| Event with expenses is deleted | Expense records are preserved            |
| Organizer is removed           | Wedding records remain intact            |

## 24.4 Guest Access Testing

- Valid invitation links.
- Invalid invitation links.
- Revoked links.
- Regenerated links.
- Public website visibility.
- Invitation-only website visibility.
- Private event restrictions.
- RSVP deadline enforcement.
- Accompanying guest restrictions.
- Gallery link authorization.

## 24.5 Media Testing

- Valid photograph uploads.
- Unsupported file rejection.
- Oversized file rejection.
- Multiple photograph uploads.
- Interrupted uploads.
- Storage quota enforcement.
- Visibility during upload processing and after validation.
- Approved photograph visibility.
- Gallery link revocation.
- Authorized media downloads.

## 24.6 Responsive Testing

Verify core organizer and guest journeys on supported mobile, tablet and desktop browsers.

## 24.7 Performance Testing

- Large guest lists.
- Large task collections.
- Expense history.
- Bulk invitation sending.
- Concurrent RSVP submissions.
- Concurrent photo uploads.
- Large photo galleries.
- Third-party service latency.

## 24.8 Accessibility Testing

- Keyboard navigation.
- Screen reader compatibility.
- Form labels.
- Focus management.
- Text contrast.
- Mobile interaction.
- Error feedback.

## 24.9 Security Testing

- Cross-wedding access attempts.
- Broken authorization.
- Malicious file uploads.
- Credential abuse.
- Invitation token abuse.
- Email abuse.
- Input injection.
- Rate limit enforcement.
- Exposure of sensitive data.

---

# 25. Out-of-Scope Features

The following features will not be included in the first major release:

## Wedding Organization

- Multiple active weddings per account.
- Professional wedding planner workspaces.
- Granular custom organizer permissions.
- Separate bride-side and groom-side workspaces.
- Private expenses between organizers.
- In-app chat.
- Real-time collaboration.
- User-facing activity logs.
- Notification center.
- Task dependencies and approval workflows.

## Financial Management

- Wedding budget planning.
- Budget allocations.
- Financial forecasting.
- Expense approval workflows.
- Vendor installment schedules.
- Vendor payment processing.
- Banking or UPI integration.

## Vendor Marketplace

- Vendor registration.
- Vendor dashboards.
- Vendor booking marketplace.
- Vendor commissions.
- Internal quotation management.
- Internal vendor messaging.
- Platform-managed vendor reviews.

## Guest Logistics

- Individual family-member records.
- Event-wise individual attendance.
- Additional guest approval workflows.
- Accommodation management.
- Hotel room allocations.
- Travel management.
- Transportation scheduling.
- Guest check-in.
- Seating arrangements.
- Dedicated catering management.
- Gift management.

## Website and Media

- Full drag-and-drop website builder.
- Custom domain management.
- Native livestream infrastructure.
- Guest video uploads.
- Facial recognition.
- AI photo discovery.
- Social networking features.

## Communication

- Automated WhatsApp invitations.
- Automated WhatsApp reminders.
- SMS invitations.
- SMS reminders.
- Push notifications.
- Scheduled automatic RSVP email reminders.

## Expansion

- Native mobile applications.
- Full offline synchronization.
- International currency support.
- Multilingual interfaces.
- AI wedding planning.
- Advanced white-label capabilities.

---

# 26. Risks and Mitigation Strategies

| Risk                          | Impact                        | Mitigation                                      |
| ----------------------------- | ----------------------------- | ----------------------------------------------- |
| Excessive development scope   | Delayed release               | Follow milestone-based delivery                 |
| Solo developer capacity       | Development bottlenecks       | Prioritize essential workflows                  |
| Low adoption                  | Weak product validation       | Test with actual couples and families           |
| Limited recurring revenue     | Commercial sustainability     | Validate per-wedding pricing                    |
| High photo storage costs      | Increased operating expenses  | Apply storage quotas and retention policies     |
| Guest upload abuse            | Harmful or unwanted content   | Technical validation, removal and rate limits          |
| Forwarded private links       | Unauthorized viewing          | Revocation, scoped access and clear disclosures |
| Cross-wedding data exposure   | Severe privacy impact         | Strict authorization and isolation testing      |
| Email delivery problems       | Missed invitations            | Delivery tracking and manual sharing fallback   |
| Email abuse                   | Service suspension            | Mailbox ownership checks, sending limits and abuse controls |
| Places API costs              | Unexpected operating expenses | Search quotas and usage monitoring              |
| Third-party API restrictions  | Integration limitations       | Provider-compliant implementation               |
| YouTube playback restrictions | Livestream unavailable        | External viewing fallback                       |
| Poor mobile experience        | Reduced guest adoption        | Mobile-first development and testing            |
| Inaccurate attendance totals  | Planning errors               | Strict RSVP calculations and validation         |
| Data loss                     | Loss of wedding information   | Backups and recovery testing                    |
| Unclear retention policies    | Privacy and cost concerns     | Publish transparent retention terms             |

---

# 27. Launch Readiness Checklist

## Product Functionality

- [ ] All P0 workflows are implemented.
- [ ] All approved P1 modules are implemented or explicitly deferred.
- [ ] Organizer and guest journeys are tested.
- [ ] Dashboard calculations are validated.
- [ ] Empty states and error handling are complete.
- [ ] Mobile layouts are verified.

## Security and Privacy

- [ ] Wedding data isolation is tested.
- [ ] Organizer permissions are enforced.
- [ ] Guest access links are secure and revocable.
- [ ] File upload validation is implemented.
- [ ] Private media access is protected.
- [ ] Sensitive operations require confirmation.
- [ ] Privacy policy is published.
- [ ] Terms and conditions are published.
- [ ] Data retention policy is defined.

## Third-Party Services

- [ ] Transactional email delivery is configured.
- [ ] Production email domain authentication is configured.
- [ ] Vendor discovery integration is validated.
- [ ] Provider terms and attribution are reviewed.
- [ ] Media storage is configured.
- [ ] Storage and communication limits are enforced.
- [ ] YouTube embedding is tested.
- [ ] Third-party service failure handling is tested.

## Operational Readiness

- [ ] Production environment is configured.
- [ ] Error monitoring is enabled.
- [ ] Usage monitoring is enabled.
- [ ] Backup procedures are configured.
- [ ] Recovery procedures are tested.
- [ ] Platform abuse handling is available.
- [ ] Support contact information is available.
- [ ] Critical operational documentation is prepared.

## Beta Launch

- [ ] Beta participants are identified.
- [ ] Feedback collection process is available.
- [ ] Infrastructure cost monitoring is enabled.
- [ ] Critical defects are resolved.
- [ ] Known limitations are communicated.

---

# 28. Definition of Done

A feature is considered complete when:

1. Its functional requirements are implemented.
2. Relevant business rules are enforced.
3. Organizer and guest permissions are correctly validated.
4. Input validation is implemented.
5. Loading, empty, error and success states are supported.
6. Responsive behavior is verified.
7. Accessibility requirements are addressed.
8. Associated calculations and records remain consistent.
9. Critical functionality is covered by appropriate tests.
10. Security and privacy requirements are satisfied.
11. Relevant documentation is updated.
12. The feature works in the intended deployed environment.

A product release is considered complete when all mandatory release requirements, critical user journeys and operational readiness criteria are satisfied.

---

# 29. Assumptions and Product Decisions

The following implementation-level product defaults are adopted for planning purposes.

| Decision                   | Selected Approach                             |
| -------------------------- | --------------------------------------------- |
| Initial interface language | English                                       |
| Expense currency           | INR                                           |
| Default wedding timezone   | Asia/Kolkata                                  |
| Wedding roles              | Admin and Manager                             |
| Multiple Admins            | Supported                                     |
| Organizer accounts         | Individual accounts with mailbox proof for sensitive flows            |
| Guest accounts             | Not required                                  |
| Wedding membership         | One active wedding per organizer              |
| RSVP model                 | One response per invitation group             |
| Additional guests          | Configurable maximum                          |
| Event assignments          | Invitation-specific                           |
| RSVP reminders             | Manual email reminders                        |
| Guest invitations          | Email and manual link sharing                 |
| Wedding website themes     | Three                                         |
| Website visibility         | Public or invitation-only                     |
| Gallery visibility         | Private by default                            |
| Guest photo publication    | Automatic after technical validation          |
| Livestream provider        | YouTube                                       |
| Completed weddings         | Remain accessible subject to retention policy |
| Initial monetization       | Free beta                                     |
| Future monetization        | One-time payment per wedding                  |
| Internal administration    | Minimal operational controls                  |

## Remaining Pre-Launch Configuration Decisions

These do not block initial development but must be finalized before public launch:

- Production domain and brand availability.
- Email delivery provider.
- Media storage provider.
- Vendor discovery provider configuration.
- Final storage and usage quotas.
- Media retention period.
- Completed wedding retention policy.
- Backup retention period.
- Account and wedding deletion timelines.
- Infrastructure capacity and monthly operating costs.
- Applicable legal and privacy obligations.
- Commercial pricing and paid entitlements.

---

# 30. Future Product Roadmap

## Version 1.x — Product Improvements

- Improved wedding website templates.
- Scheduled email reminders.
- Enhanced guest management.
- Improved reports and exports.
- Increased gallery capabilities.
- User experience refinements.
- Product payment integration.

## Version 2.0 — Communication and Professional Expansion

- Automated WhatsApp communication.
- SMS reminders.
- Multiple wedding workspaces.
- Professional wedding planner accounts.
- Client collaboration.
- Reusable wedding templates.
- Additional commercial packages.

## Version 3.0 — Intelligent Wedding Platform

- AI wedding checklist generation.
- AI wedding planning assistant.
- Multilingual invitation generation.
- Intelligent expense insights.
- AI-powered guest assistance.
- Advanced media organization.
- Consent-based photo discovery.

## Long-Term Expansion

- International markets.
- Native mobile applications.
- Vendor marketplace.
- Professional wedding planning ecosystem.
- White-label solutions.

Future features are subject to customer validation and operational feasibility.

---

# 31. Final Product Definition

Make My Marriage is a wedding-centric digital management platform designed for couples and their families.

It enables users to collaboratively manage wedding preparations, track expenses, coordinate vendors, invite guests, collect RSVPs, publish personalized wedding websites, share livestreams and preserve wedding memories.

The product combines three stages of the wedding journey:

**Before the Wedding**

Collaborative planning, event management, tasks, expense tracking, vendors and guest invitations.

**During the Wedding**

Event information, guest communication, livestreams and QR-based photo collection.

**After the Wedding**

Private photo galleries, wedding recordings, completed wedding information and preserved memories.

Make My Marriage will begin as a simple, publicly usable wedding management product with the foundation required for future commercial growth.

**Plan Together. Celebrate Together.**

---

**End of Product Requirements Document — Version 1.0**
