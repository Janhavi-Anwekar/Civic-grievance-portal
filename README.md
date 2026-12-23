# JanSetu – AI-Powered Public Grievance Management System

> **Project:** JanSetu  
> **Purpose:** An AI-powered platform for citizens to submit, track and manage public grievances and connect them with the appropriate government departments.  
> **Project type:** Full-stack web application with AI-assisted voice processing, complaint classification and historical complaint retrieval.  
> **Current development stage:** Core complaint submission, authentication, database persistence and OTP workflows have been developed. The redesigned Voice/Text complaint registration experience and broader AI-assisted complaint processing are being developed incrementally.

---

# 1. Project Overview

## What is JanSetu?

JanSetu is an AI-powered public grievance management platform designed to make it easier for citizens to report problems to government departments.

Citizens often face difficulties when submitting complaints because:

- They may not know which government department is responsible for their problem.
- They may not know how to write a formal complaint.
- They may not be comfortable using English.
- They may have difficulty explaining their problem through lengthy forms.
- They may not know how to track the status of an existing complaint.
- Government departments may receive complaints that are incomplete, incorrectly categorized or sent to the wrong department.

JanSetu aims to solve these problems through a centralized complaint registration and management platform.

The system will allow citizens to submit grievances using either text or voice. AI services will help convert spoken information into structured complaint details, identify missing information, classify complaints and retrieve relevant historical cases.

The platform will also provide complaint tracking and role-based dashboards for citizens, department officers and administrators.

## Main objectives

1. Make public grievance registration simple and accessible.
2. Support English, Hindi and Marathi.
3. Allow citizens to submit complaints through voice or text.
4. Use AI to extract structured information from natural speech.
5. Identify missing or invalid information before complaint submission.
6. Classify complaints and identify the appropriate government department.
7. Use historical complaint information to recommend relevant resolutions.
8. Provide permanent complaint IDs and complaint tracking.
9. Protect citizen information through authentication and role-based access.
10. Help government departments manage and resolve complaints more efficiently.

---

# 2. Main User Roles

JanSetu has three primary roles.

## 2.1 Citizen

Citizens can:

- Register an account.
- Verify their mobile number using OTP.
- Log in and log out.
- Submit complaints using text or voice.
- Review and correct complaint information before submission.
- Receive a permanent complaint ID.
- Track their complaints.
- View their complaint history.
- View complaint status and updates.

## 2.2 Department Officer

Department officers can:

- Log in using an authorized officer account.
- Access the department officer dashboard.
- View and review complaints assigned to their department.
- Update complaint status.
- Add remarks alongside status updates.
- Record resolution information and process assigned complaints.

Officers should only access complaints authorized for their department.

## 2.3 Administrator

Administrators will manage the overall platform.

Planned responsibilities include:

- Managing users and department officers.
- Managing government departments.
- Managing complaint categories and subcategories.
- Managing department mappings.
- Monitoring complaints.
- Managing system configuration.
- Viewing platform-wide reports and statistics.
- Managing authorized administrative operations.

---

# 3. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19 | User interface |
| Language | TypeScript | Type safety |
| Build tool | Vite 8 | Frontend development and build |
| Styling | Tailwind CSS v4 | UI styling |
| Routing | React Router | Page navigation |
| Internationalization | i18next | English, Hindi and Marathi |
| Backend | Python FastAPI | API and business logic |
| Validation | Pydantic | Request and response validation |
| Database | PostgreSQL | Persistent application data |
| ORM | SQLAlchemy | Database operations |
| Migrations | Alembic | Database schema changes |
| Reverse proxy | Nginx | HTTP request forwarding |
| Speech recognition | Whisper | Voice-to-text transcription |
| Language model | Qwen | Structured information extraction and classification |
| Vector database | ChromaDB (planned) | Historical complaint retrieval |
| Embeddings | Embedding model (to be finalized) | Semantic similarity search |
| Browser audio | MediaRecorder API | Recording citizen voice |

The AI services are intended to run on separate AI-processing laptops. The main backend laptop communicates with these machines through APIs.

**Important:** Whisper, Qwen, Ollama and AI model runtimes must not be installed on the backend laptop. The backend is responsible for API communication, validation, database operations and application logic.

---

# 4. High-Level System Architecture

The application is divided into frontend, reverse proxy, backend, database and remote AI-processing services.

```text
                    CITIZEN
                       |
                       v
                REACT FRONTEND
                 (Vite :5173)
                       |
                       v
                    NGINX
                    (:80)
                       |
                       v
                 FASTAPI BACKEND
                 (Port :8000)
                       |
          +------------+-------------+
          |            |             |
          v            v             v
       PostgreSQL   Remote AI     Business Logic
       Database     Services      and Validation
                       |
                +------+------+
                |             |
                v             v
             Whisper         Qwen
           Transcription   Extraction/
                           Classification
```

Additional planned AI processing:

```text
             FASTAPI BACKEND
                    |
                    v
          HISTORICAL CASE SEARCH
                    |
                    v
              Embeddings
                    |
                    v
               ChromaDB
                    |
                    v
          Similar Historical Cases
                    |
                    v
          Backend Decision Engine
                    |
                    v
        Department Recommendation
```

## 4.1 Frontend

The React frontend is responsible for:

- Displaying application pages.
- Citizen registration and login.
- Complaint input through voice and text.
- Recording and previewing audio.
- Displaying extracted complaint information.
- Collecting missing information.
- Showing review and OTP screens.
- Complaint tracking.
- Citizen and administrator dashboards, plus the department officer dashboard.
- Supporting English, Hindi and Marathi.

The frontend communicates with the backend through HTTP APIs.

The frontend must not independently decide that a complaint has been successfully registered. Successful registration must be confirmed by the backend.

## 4.2 Nginx

Nginx is the network entry point and reverse proxy for the application.

Current intended local configuration:

- Nginx: port 80
- FastAPI: port 8000
- React/Vite: port 5173

Request flow:

```text
Browser
   |
   v
http://localhost
   |
   v
Nginx :80
   |
   v
FastAPI :8000
```

Nginx forwards API requests to FastAPI.

Examples:

- `/health`
- `/api/...`

Nginx does not perform complaint classification, database validation or AI processing.

Future responsibilities may include:

- HTTPS termination.
- Request-size limits.
- Rate limiting.
- Timeouts.
- Load balancing across multiple backend instances.

Initially, a single FastAPI instance is sufficient.

## 4.3 FastAPI Backend

FastAPI is the main application backend.

Its responsibilities include:

- API endpoints.
- Authentication and authorization.
- OTP verification.
- Request validation.
- Complaint registration.
- Database transactions.
- Complaint ID generation.
- AI API communication.
- AI output validation.
- Complaint classification and routing logic.
- Complaint tracking.
- Notifications and other future integrations.

The backend remains the authority for application data and business decisions.

## 4.4 PostgreSQL

PostgreSQL stores persistent application information.

The database is intended to contain:

- Citizen accounts.
- Complaints.
- OTP verification information.
- Pending guest complaint submissions.
- Authentication rate-limit information.
- Department and category master data.
- Future complaint history and resolution information.

The database is not replaced by browser localStorage.

---

# 5. Complaint Registration – Complete User Journey

JanSetu supports three important citizen situations.

## Flow A – Registered and Logged-in Citizen

A registered citizen should not need to enter their personal details again.

Expected flow:

1. Citizen logs in.
2. Citizen clicks Register a Complaint.
3. Backend identifies the authenticated user.
4. Frontend displays the citizen's saved profile information as read-only information.
5. Citizen chooses the complaint input method.
6. Citizen enters complaint details through text or voice.
7. Voice details are transcribed and extracted where applicable.
8. Missing complaint information is collected.
9. Citizen reviews and confirms the complaint.
10. Backend creates the complaint linked to the existing user.
11. Permanent complaint ID is returned.

No additional OTP should be requested for this authenticated submission.

The backend must obtain the citizen identity from the authenticated session, not from user IDs supplied by the frontend.

## Flow B – Completely Unregistered Citizen

An unregistered citizen should have two alternative input methods.

### Initial screen

When the citizen clicks Register a Complaint, the application should display:

**How would you like to file your complaint?**

Two options:

1. Voice Complaint
2. Text Complaint

The citizen chooses either option.

Neither option should force the citizen to complete the other input method.

### Option 1 – Voice Complaint

#### Step 1: Language selection

The citizen chooses:

- English
- Hindi
- Marathi

The selected language is used for voice-processing instructions and passed to Whisper as the expected transcription language.

#### Step 2: Speaking checklist

Before recording begins, display the information the citizen should speak.

**Personal information**

Mandatory:

- Full name.
- Mobile number.
- Complete residential address.

Optional:

- Age.
- Gender.
- Email.

**Complaint information**

Mandatory fields must follow the backend's actual validation rules. The expected information includes:

- Complaint description.
- Category.
- Subcategory.
- Complaint location.
- City.
- Area.
- Duration of the problem.

Optional fields may include:

- Ward number, if not required by the applicable backend rules.
- Number of affected people.
- Preferred department.
- Complaint title.

The screen must clearly identify mandatory and optional fields.

Instruction to the citizen:

"Speak naturally. You do not need to follow a fixed sentence format. Try to include all mandatory details in one recording."

#### Step 3: Recording

Display one main recording button.

The citizen can:

- Start recording.
- Stop recording.
- Listen to the recording.
- Record again if necessary.

One recording should collect both personal details and complaint information.

#### Step 4: Transcription

The audio is sent to the FastAPI backend.

The backend forwards the recording to the remote Whisper service.

Whisper converts the speech into text.

The citizen can review or correct the transcript.

#### Step 5: AI information extraction

The transcript is sent to the remote Qwen service.

Qwen extracts structured information, such as:

- Full name.
- Mobile number.
- Address.
- Complaint description.
- Category.
- Subcategory.
- Location.
- Duration.
- Other supported fields.

Qwen should return structured data rather than directly writing to the database.

#### Step 6: Missing-information collection

The backend validates the extracted fields.

If required information is missing, invalid or unclear, show only the fields requiring attention.

For example:

"Your area name is missing. Please provide your area name."

The citizen gets two choices:

- Speak Missing Details.
- Fill Directly.

Follow-up recordings should only extract the requested missing or unclear fields.

Previously validated information must be preserved.

If the citizen explicitly corrects an existing field, the new value must replace the previous value.

After every follow-up, the entire combined information must be validated again.

This process continues until all mandatory fields are valid.

#### Step 7: Final review

Display all extracted personal and complaint information in readable, editable text.

The citizen can correct any field.

#### Step 8: OTP verification

After the citizen confirms the review:

1. Send OTP to the supplied mobile number.
2. Verify the OTP.
3. Create or reuse the correct User record.
4. Create the Complaint record.
5. Commit both changes safely.
6. Return the permanent complaint ID.

No permanent User or Complaint record should be created before successful OTP verification.

### Option 2 – Text Complaint

The citizen manually fills in the existing complaint form.

The form collects the required personal and complaint information.

After validation:

1. Display the review screen.
2. Allow editing.
3. Ask the citizen to confirm.
4. Send OTP.
5. Verify OTP.
6. Create or reuse the correct User record.
7. Create the Complaint record.
8. Return the permanent complaint ID.

Both Voice and Text submissions must use the same final validation, review and registration process.

## Flow C – Registered but Logged-Out Citizen

A citizen may have an existing verified account but may not be logged in.

Expected behaviour:

1. Citizen chooses Voice Complaint or Text Complaint.
2. Citizen supplies the required information, including their mobile number.
3. Backend checks account ownership without exposing whether the mobile number is registered.
4. The generic OTP response is returned.
5. After successful OTP verification, the existing account is reused.
6. Existing profile information is preserved.
7. The complaint is linked to the existing user.
8. No duplicate User record is created.

The system must not reveal whether a mobile number belongs to an existing account before verification.

---

# 6. AI Architecture

AI is intended to assist the complaint-management process, not replace backend validation or human decision-making.

## 6.1 Whisper – Speech-to-Text

Purpose:

Convert citizen voice recordings into text.

Expected input:

- Audio recording.
- Selected language, where supported.

Expected output:

- Transcribed text.
- Language-related metadata, if provided by the service.

Whisper does not create complaint records or decide complaint categories.

## 6.2 Qwen – Information Extraction

Purpose:

Extract structured information from citizen-provided text.

Expected input:

- Transcribed complaint.
- Selected language.
- Extraction mode.
- Existing information, when handling follow-up recordings.
- Target missing fields, when applicable.

Expected output:

Structured citizen and complaint information, along with missing or unclear field information.

The backend validates Qwen's output.

Qwen must not invent information or directly modify PostgreSQL.

## 6.3 Complaint Classification

Planned responsibility of Qwen:

- Identify complaint category.
- Identify subcategory.
- Suggest appropriate department.
- Extract relevant details from the complaint.
- Identify potentially sensitive complaints.
- Return structured classification results.

Department and category IDs must be checked against the backend's master data.

## 6.4 RAG – Historical Complaint Retrieval

RAG stands for Retrieval-Augmented Generation.

JanSetu plans to use historical complaint information to find similar previously submitted complaints.

Expected process:

1. Obtain the current complaint.
2. Generate an embedding using the selected embedding model.
3. Search similar historical complaint embeddings in ChromaDB.
4. Retrieve relevant previous cases.
5. Examine their recorded resolutions.
6. Pass relevant historical information to the backend decision engine and, where appropriate, Qwen for assistance.
7. Produce recommendations for review.

Historical solutions are recommendations, not automatically approved decisions.

## 6.5 Backend Decision Engine

The decision engine is backend business logic.

It considers:

- Complaint category.
- Department mapping.
- AI confidence.
- Sensitivity.
- Similar historical cases.
- Automatic-resolution eligibility.
- Existing business rules.

High-sensitivity or uncertain complaints should be sent for human review.

The backend, not Qwen alone, decides whether automatic handling is permitted.

---

# 7. Planned Distributed AI Architecture

The project intends to distribute AI processing across separate laptops.

The exact machine assignments and final network configuration are to be confirmed.

| Machine | Intended responsibility |
|---|---|
| AI Laptop 1 | Whisper speech transcription |
| AI Laptop 2 | Qwen extraction and classification |
| AI Laptop 3 | ChromaDB and historical complaint retrieval |
| Backend Laptop | FastAPI, PostgreSQL, Nginx and business logic |

The backend laptop should not install AI models or AI runtimes.

The backend communicates with remote AI services through configured HTTP APIs.

Current configuration variables include:

```env
CIVIC_API_WHISPER_API_URL=
CIVIC_API_QWEN_API_URL=
CIVIC_API_QWEN_MODEL=
CIVIC_API_AI_REQUEST_TIMEOUT_SECONDS=
```

These are remote service configuration values.

The actual service URLs, ports, network addresses and model deployment details must be configured according to the final laptop setup.

## Future distributed processing

A message queue such as RabbitMQ may later be introduced for asynchronous processing.

Potential benefits:

- Separate AI services can process assigned tasks.
- Long-running requests do not block the main application.
- Failed jobs can be retried safely.
- AI services can be scaled independently.
- Processing can be monitored.

Queue-based processing and fault tolerance are future architectural improvements, not assumptions about the current implementation.

---

# 8. Database Architecture

PostgreSQL is the persistent data store.

SQLAlchemy handles database operations and Alembic manages schema migrations.

## Main database entities

### Users

Stores citizen account information.

The current User model includes account and profile fields such as:

- User ID.
- Full name.
- Mobile number.
- Email, if supplied.
- Residential address.
- Preferred language.
- Verification status.
- Role.
- Account timestamps.

Mobile number must be unique.

Email should be unique when supplied, subject to the application's database constraints.

### Complaints

Stores submitted grievances.

Expected information includes:

- Permanent complaint ID.
- User ID.
- Complaint title.
- Complaint description.
- Category.
- Subcategory.
- Location.
- City.
- Area.
- Ward, if applicable.
- Duration.
- Affected-person count, if supplied.
- Input method.
- Idempotency key.
- Complaint status.
- Department assignment.
- Creation and update timestamps.

The complaint's `user_id` links it to the Users table.

Do not store a list of complaint IDs inside the User record. Retrieve complaints using their user ID.

### Pending Complaint Submissions

Stores temporary guest submissions awaiting OTP verification.

It may contain:

- Submission token.
- Mobile number.
- Temporary complaint information.
- Idempotency key.
- Expiration information.
- Completion information.

Pending submissions must not be treated as permanently registered complaints.

### OTP Verifications

Stores OTP verification information.

Security requirements include:

- OTP hashes rather than plaintext OTP storage.
- Expiry timestamps.
- Attempt counts.
- Consumption timestamps.
- Purpose of verification.
- Appropriate association with the user or pending submission.

### Authentication Rate Limits

Supports protection against repeated login and OTP attempts.

### Future master data

The database will also need structured master data for:

- Government departments.
- Complaint categories.
- Complaint subcategories.
- Department-category mappings.
- Complaint status definitions.
- Sensitivity classifications.
- Automatic-resolution eligibility.

The exact tables and constraints should follow the existing database models and migrations.

---

# 9. Authentication and Security

Authentication is handled by the backend.

Important security requirements:

- Mobile OTP verification.
- Secure session management.
- HttpOnly session cookies.
- CSRF protection where applicable.
- OTP expiry.
- OTP attempt limits.
- OTP resend cooldown.
- Rate limiting.
- Role-based access control.
- Database constraints.
- Server-side validation.
- Transactional complaint creation.
- Idempotent submission handling.

## Role-based access control

| Role | Access |
|---|---|
| Citizen | Own profile and own complaints |
| Department Officer | Complaints authorized for their department |
| Administrator | Authorized platform administration |

Frontend route protection alone is insufficient.

Every protected operation must be authorized by the backend.

---

# 10. Complaint Tracking

Every successfully registered complaint receives a permanent complaint ID.

Expected format:

```text
CR-YYYY-XXXXXXXX
```

The complaint ID is used for complaint identification and tracking.

The tracking feature should:

- Accept a complaint ID.
- Authenticate the citizen or securely validate the required ownership information according to the implemented tracking policy.
- Retrieve the correct complaint from PostgreSQL.
- Display complaint status.
- Display relevant department information.
- Display permitted updates and remarks.
- Prevent unauthorized users from accessing private complaint information.

The tracking feature retrieves complaint information from PostgreSQL and displays the complaint status and permitted updates.

---

# 11. Current Project Implementation Status

## 11.1 Implemented functionality

| Feature | Status |
|---|---|
| React frontend | Implemented |
| FastAPI backend | Implemented |
| Nginx reverse proxy | Implemented in local setup |
| Frontend-to-backend complaint API | Implemented |
| PostgreSQL integration | Implemented |
| SQLAlchemy integration | Implemented |
| Alembic migrations | Implemented |
| User and Complaint persistence | Implemented |
| Permanent complaint ID generation | Implemented |
| Citizen authentication | Implemented |
| OTP verification | Implemented |
| Guest complaint submission | Implemented |
| Logged-in complaint submission | Implemented |
| Existing account reuse | Implemented |
| Idempotency protection | Implemented |
| Remote Whisper API client | Implemented |
| Remote Qwen API client | Implemented |
| Browser voice recording | Implemented |
| Voice transcription and extraction integration | Implemented at API integration level |
| Complaint tracking backend integration | Implemented |
| English, Hindi and Marathi translations | Implemented for existing UI |

## 11.2 Voice/Text registration improvements

The unregistered citizen complaint-registration experience is being expanded with a dedicated voice/text entry flow.

Planned changes:

- New initial Voice Complaint / Text Complaint choice.
- Dedicated voice-registration screen.
- English, Hindi and Marathi selection.
- Speaking checklist before recording.
- Single initial recording for personal and complaint details.
- Iterative collection of missing or unclear information.
- Follow-up voice input targeting only missing fields.
- Manual correction of missing or incorrect fields.
- Common review screen.
- Updated optional age and gender extraction.
- Updated translations.
- Full regression and browser testing.

The remaining work is listed in the roadmap below.

---

# 12. What Remains to Be Developed

The following roadmap separates the immediate work from later AI and operational improvements.

## Phase A – Complete and verify complaint registration redesign

Priority: Immediate.

- Implement initial Voice/Text selection.
- Implement dedicated voice screen.
- Implement language selection.
- Add the speaking checklist.
- Implement iterative missing-field collection.
- Preserve previously valid information.
- Allow explicit corrections.
- Make frontend and backend validation consistent.
- Complete the common review screen.
- Verify OTP and database registration.
- Test all three languages.
- Test both input methods.

## Phase B – Complete and verify authentication and role-based workflows

- Verify citizen registration.
- Verify OTP security.
- Verify login and logout.
- Verify session expiration.
- Verify citizen data isolation.
- Verify department officer access.
- Verify administrator permissions.
- Verify frontend and backend role protection.
- Test all authentication regression scenarios.

## Phase C – AI Complaint Classification

Develop and integrate the structured complaint-classification pipeline.

Expected tasks:

- Finalize complaint category master data.
- Finalize subcategory master data.
- Map categories and subcategories to government departments.
- Finalize Qwen structured output schema.
- Validate returned department and category IDs.
- Add confidence handling.
- Add sensitivity classification.
- Handle uncertain classifications through manual review.
- Test English, Hindi and Marathi complaints.

## Phase D – Historical Complaint Retrieval (RAG)

- Collect and clean historical complaint data.
- Review `history.csv`.
- Identify available complaint and resolution fields.
- Choose an embedding model.
- Generate embeddings.
- Set up ChromaDB.
- Store historical complaint vectors and metadata.
- Implement similarity search.
- Retrieve relevant previous complaints.
- Evaluate retrieval accuracy.
- Pass historical results to the decision engine.

Historical data must be cleaned and checked before use.

## Phase E – Backend Decision Engine

- Implement confidence-based decision rules.
- Implement sensitivity-based handling.
- Implement department recommendation.
- Implement human-review requirements.
- Implement automatic-resolution eligibility checks.
- Ensure historical recommendations do not automatically become approved resolutions.
- Log decisions and relevant reasoning for auditing.

## Phase F – Enhance Department Workflow

The department officer dashboard, complaint review, status updates and officer remarks are implemented. Further work can include:

- More advanced complaint assignment and reassignment controls.
- Escalation workflow.
- Structured resolution information and attachments.
- Improved citizen-facing update history.
- Department-level workload and performance views.

## Phase G – Notifications

- OTP delivery integration.
- Complaint registration confirmation.
- Complaint status updates.
- Department notifications.
- Resolution notifications.
- Notification history.

SMS, email or other providers must be configured before claiming that a notification has actually been sent.

## Phase H – Distributed AI and reliability

- Finalize laptop-to-laptop network configuration.
- Deploy remote Whisper service.
- Deploy remote Qwen service.
- Deploy vector retrieval service.
- Configure service health checks.
- Add request timeouts.
- Add safe retries.
- Introduce a queue if asynchronous processing is required.
- Implement job monitoring.
- Handle AI service unavailability.
- Consider service redundancy and load balancing.

## Phase I – Final testing and deployment

- Full backend tests.
- Frontend tests.
- End-to-end tests.
- Security testing.
- Database backup and recovery.
- Performance testing.
- Deployment configuration.
- HTTPS.
- Logging and monitoring.
- Production environment variables.
- Deployment documentation.

---

# 13. Current Local Development Environment

The project is developed on Windows.

Local development services:

| Service | Local address |
|---|---|
| React/Vite | `http://localhost:5173` |
| Nginx | `http://localhost` |
| FastAPI | `http://127.0.0.1:8000` |
| FastAPI health | `http://127.0.0.1:8000/health` |
| Nginx health proxy | `http://localhost/health` |
| FastAPI Swagger docs (through Nginx) | `http://localhost/api/docs` |

The Nginx configuration should forward `/api/` and `/health` to the FastAPI backend.

---

# 14. Running the Project Locally

The commands below describe the intended local workflow. Actual folder names, virtual environments, requirements files and Nginx installation paths must be checked against the current machine.

## Prerequisites

Install or configure:

- Node.js and npm.
- Python.
- PostgreSQL.
- Nginx.
- Project dependencies.
- Access to remote AI service endpoints if voice processing is being tested.

## 14.1 Start PostgreSQL

Ensure the PostgreSQL service is running.

Verify that the project database exists and that the backend has valid database credentials.

Database configuration should be supplied through environment variables rather than hardcoded credentials.

## 14.2 Start FastAPI

Open PowerShell and navigate to the backend directory.

Activate the correct Python virtual environment.

Install dependencies using the project's requirements file if needed:

```powershell
python -m pip install -r requirements.txt
```

Run FastAPI:

```powershell
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

The command assumes `main.py` contains the FastAPI application and is located in the backend working directory. Adjust the module path if the repository structure differs.

Verify:

```text
http://127.0.0.1:8000/health
```

Swagger documentation through Nginx:

```text
http://localhost/api/docs
```

If accessing FastAPI directly, the direct URL is `http://127.0.0.1:8000/api/docs` when the same custom docs path is configured.

## 14.3 Start Nginx

Start Nginx from its actual installation directory.

For a manually installed Windows Nginx distribution, the command is generally:

```powershell
start nginx
```

Verify:

```text
http://localhost/health
```

This should return the FastAPI health response through Nginx.

Do not assume Nginx is installed at `C:\nginx`. Use the actual installation path and configuration.

## 14.4 Start the React frontend

Navigate to the frontend/project root directory:

```powershell
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

The frontend's API configuration should use the configured API base URL.

Example:

```env
VITE_API_BASE_URL=http://localhost
```

Check the existing environment configuration before changing it.

---

# 15. Environment Configuration

Do not commit secrets, passwords, OTP credentials or production API keys to Git.

Example configuration placeholders:

### Frontend

```env
VITE_API_BASE_URL=http://localhost
```

### Backend

```env
DATABASE_URL=
SECRET_KEY=
CIVIC_API_WHISPER_API_URL=
CIVIC_API_QWEN_API_URL=
CIVIC_API_QWEN_MODEL=
CIVIC_API_AI_REQUEST_TIMEOUT_SECONDS=
```

The actual environment variable names should follow the existing settings implementation.

Other required configuration may include:

- Database username and password.
- Database host and port.
- Session configuration.
- CSRF configuration.
- OTP delivery provider credentials.
- CORS settings.
- Development/production environment mode.
- Remote AI service authentication, if applicable.

Use `.env.example` to document required variables without exposing real values.

---

# 16. Testing Strategy

The project should be tested at multiple levels.

## Backend tests

Backend test modules include:

```text
backend/tests/test_api.py
backend/tests/test_submission_flows.py
backend/tests/test_voice_pipeline.py
backend/tests/test_auth_rbac.py
backend/tests/test_e2e_submission_nginx.py
backend/tests/test_e2e_auth_nginx.py
backend/tests/test_track.py
```

Run the project's configured test command. If pytest is used:

```powershell
python -m pytest
```

Verify:

- Complaint creation.
- Database persistence.
- OTP verification.
- Duplicate prevention.
- Transaction rollback.
- Guest submission.
- Authenticated submission.
- Existing account reuse.
- Voice extraction.
- Missing-field validation.
- Tracking.
- RBAC.

## Frontend checks

```powershell
npm run build
npm run lint
```

Also verify:

- English translations.
- Hindi translations.
- Marathi translations.
- Translation-key parity.
- Voice recording.
- Manual complaint entry.
- Review and correction.
- OTP verification.
- Complaint tracking.

## Important end-to-end security tests

1. Citizen A must not access Citizen B's private complaints.
2. A citizen must not access administrator APIs.
3. A department officer must not access unauthorized departments.
4. An invalid OTP must not create permanent records.
5. A failed database transaction must not create partial User/Complaint records.
6. Repeated submission attempts must not create duplicate complaints.
7. A registered mobile number must not create duplicate User accounts.

---

# 17. Important Development Rules

These rules should be followed throughout the project.

1. PostgreSQL is the source of truth for permanent application data.
2. Do not use localStorage as a replacement for backend complaint registration.
3. Do not display success before the backend confirms successful registration.
4. Do not create permanent guest User or Complaint records before successful OTP verification.
5. Keep OTP verification and guest User/Complaint creation transactionally safe.
6. Use idempotency to prevent duplicate submissions.
7. Backend validation is authoritative.
8. AI-generated values must be validated before use.
9. AI must not invent missing citizen information.
10. Historical complaint resolutions are recommendations, not automatic approvals.
11. Sensitive complaints must follow appropriate human-review rules.
12. Do not install Whisper, Qwen, Ollama or other AI runtimes on the backend laptop.
13. Keep remote AI services separate from the main application backend.
14. Preserve existing authentication, tracking and dashboard functionality when adding features.
15. Keep English, Hindi and Marathi translations synchronized.
16. Use database migrations for schema changes.
17. Never commit real credentials or sensitive citizen information.
18. Test changes before reporting them as completed.

---

# 18. Suggested Repository Structure

The following is a conceptual structure. It is not a claim that every folder already exists in the current repository.

```text
JanSetu/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── locales/
│   │   ├── context/
│   │   ├── hooks/
│   │   └── types/
│   │
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── main.py
│   ├── api/
│   ├── schemas/
│   ├── models/
│   ├── services/
│   ├── database/
│   ├── migrations/
│   ├── tests/
│   └── requirements.txt
│
├── nginx/
│   └── nginx.conf
│
├── docs/
│   ├── architecture.md
│   ├── database.md
│   └── api.md
│
├── .env.example
├── .gitignore
└── README.md
```

Retain the actual existing project directory structure when implementing changes.

---

# 19. Long-Term Vision

The long-term goal of JanSetu is to create a complete AI-assisted public grievance management system.

A citizen should be able to describe a problem naturally in their preferred language without needing to understand government department structures or complaint terminology.

The system should:

1. Understand the citizen's complaint.
2. Collect missing information.
3. Validate the submission.
4. Identify the relevant category and department.
5. Retrieve similar historical complaints.
6. Recommend possible resolutions.
7. Route the complaint to the appropriate department.
8. Allow officers to review and resolve it.
9. Keep the citizen informed.
10. Provide transparent complaint tracking.

The system should combine AI assistance with backend validation, secure data handling and human decision-making.

**JanSetu's central goal is to make government grievance submission easier for citizens and complaint handling more structured and efficient for government departments.**

---

# 20. Project Status Summary

| Area | Current position |
|---|---|
| Frontend and backend foundation | Developed |
| Nginx reverse proxy | Configured for local development |
| PostgreSQL persistence | Implemented |
| Citizen authentication and OTP | Implemented |
| Guest complaint registration | Implemented |
| Existing account reuse | Implemented |
| Complaint tracking | Implemented |
| Remote Whisper integration | Implemented at API integration level |
| Remote Qwen integration | Implemented at API integration level |
| Redesigned Voice/Text entry screen | Planned / implementation pending confirmation |
| Voice missing-information loop | Planned / implementation pending confirmation |
| Complete AI complaint classification | Remaining |
| ChromaDB historical retrieval | Remaining |
| RAG pipeline | Remaining |
| Backend decision engine | Remaining |
| Advanced department workflow enhancements | Remaining |
| Notifications | Remaining / provider integration to be verified |
| Distributed AI deployment | Remaining |
| Production deployment and monitoring | Remaining |

**Current development priority:** Complete and test the unregistered citizen Voice/Text complaint registration experience first. Then stabilize authentication, submission and tracking before moving into complaint classification, RAG and automated department workflows.