# Specialist identity and customer requests

Local development creates its private encryption key in `data/identity-dev.key`.
Use fictional identity details and test images in the local demo.

Registration requires first name, last name, national ID and mobile number.
Identity details are encrypted during account creation. Production uses the
configured `IDENTITY_ENCRYPTION_KEY`, or creates a persistent 32-byte key in
`data/identity.key` with owner-only permissions. Store and back up the key
separately from SQLite and Git. Existing encrypted records require the same key
after a restart or restore.

Specialists upload both identity documents and wait for reviewer approval.
Until approval, the API blocks specialty saves, exams and the work sections.
Replacing identity documents or changing the legal name or national ID sends
the profile back for review. Specialty selection triggers required exams when
the specialist submits the selection. Only passing specialties can be saved.

Give an existing administrator permission to review identity records with
`npm run admin -- grant-identity <customer-mobile>`. The reviewer opens
`/admin/identity` to compare the name and code with both documents and record
the decision. Replacing a document sends it for review again. Remove access with
`npm run admin -- revoke-identity <customer-mobile>`. This workflow is a manual
review. The national ID checksum helps catch typing errors.

If the TLS proxy uses the example 16 KiB request limit, allow up to 900 KiB only
on `PUT /api/professional/documents/national-card` and
`PUT /api/professional/documents/birth-certificate`. Apply the same HTTPS proxy
headers and no-cache behavior used for other private API routes.

Customers publish work from their account. Approved specialists see only ads
matching their saved specialties and can initiate private conversations for
those services. A specialist explicitly accepts collaboration, and the customer
selects that specialist after receiving a message. Both phone numbers are
returned only to those two participants after both have accepted. The selected
specialist marks the job done, then the
customer confirms completion and can leave one review. A customer
can also review an assigned paid booking after the service date by confirming
that the specialist completed it. New requests use the ad and conversation
flow. Specialist tariff editing and tariff display have been removed.
