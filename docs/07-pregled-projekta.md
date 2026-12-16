# 07 - Review of the Assigned Project

## 1. Project Description

PopraviBlok is a web application for reporting and managing maintenance issues in residential buildings. Residents can report problems, building managers can set priorities and assign technicians, and technicians can complete repairs.

The project uses React, TypeScript, Supabase, and PostgreSQL.

## 2. Review of Implemented MVP Features

I ran the project locally using Docker, Supabase CLI, and the Vite development server.

During manual testing, I successfully checked the following features:

- User registration and login
- Submitting and approving a request for a new building
- Joining an existing building using an access code
- Reporting a new maintenance issue
- Setting issue priorities and assigning technicians
- Accepting assigned tasks and changing their status
- Marking issues as resolved and confirming the repair
- Viewing the history of issue status changes

## 3. Review of Five User Stories

| User Story | Testing Result |
|---|---|
| US-01 - Request a New Building | I successfully submitted a building request and approved it as an administrator. |
| US-02 - Join a Building Using a Code | A second user requested access to the building and received access after approval. |
| US-03 - Report a Maintenance Issue | A resident reported a broken elevator. The issue appeared in the list with the status "New". |
| US-04 - Issue Triage and Technician Assignment | The building manager set the priority to urgent and assigned the issue to a technician. |
| US-05 - Controlled Issue Status Changes | I successfully tested the normal status changes and checked the issue history. Invalid or unauthorized status changes have not been tested separately. |

## 4. Conclusion

The main MVP features tested during the review are working correctly. I successfully completed the normal workflow, from reporting a maintenance issue to confirming that it was resolved.

To fully verify all acceptance criteria, additional tests would be needed for invalid inputs, rejected requests, invalid status transitions, and user permission restrictions.