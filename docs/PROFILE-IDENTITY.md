# Specialist identity and customer requests

Local development creates its private encryption key in `data/identity-dev.key`.
Use fictional identity details and test images in the local demo.

The production app enables identity capture when `IDENTITY_ENCRYPTION_KEY` is
set to a persistent, randomly generated 32-byte key encoded as 64 hexadecimal
characters. Store and back up the key separately from SQLite and the Git
repository. Existing encrypted records require the same key after a restart or
restore.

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

Customers publish work from their account. Specialists with a saved work
profile can initiate a private conversation. The customer can select a specialist
after receiving a message. The selected specialist marks the job done, then the
customer confirms completion and can leave one review. A customer
can also review an assigned paid booking after the service date by confirming
that the specialist completed it. Specialist tariffs appear as indicative
prices in the profile.
