# English Dyslexia Research Data Collection Platform

> **IMPORTANT REGULATORY & RESEARCH NOTICE:**
> This platform is intended solely for trained researchers and examiners to collect structured behavioral observations, child responses, and raw audio recordings for research analysis. 
> 
> The system does **NOT** diagnose dyslexia, predict dyslexia, classify a child as dyslexic or non-dyslexic, generate medical conclusions, generate diagnostic risk scores, or provide clinical recommendations.

---

## 1. Product Overview

The **English Dyslexia Research Data Collection Platform** provides an end-to-end, school-tested web application for administering standardized child literacy research tasks, capturing synchronized browser audio, preserving raw audio files, facilitating human examiner verification, and exporting structured datasets for statistical and acoustic analysis.

### Standardized Research Task Battery (T01 - T07)
1. **T01 - Letter Naming**: Presentation of uppercase and lowercase letters; spoken letter name production.
2. **T02 - Letter Sounds**: Presentation of graphemes and digraphs; associated phoneme production.
3. **T03 - Word Reading**: Graded real word stimuli presented individually; oral reading accuracy.
4. **T04 - Pseudoword Reading**: Phonologically regular nonwords (clearly labeled development stimuli); decoding fluency.
5. **T05 - Sentence Reading**: Complete sentence presentation; sentence-level oral reading fluency.
6. **T06 - Passage Reading**: Continuous connected narrative text with continuous oral recording across the entire passage.
7. **T07 - Phonological Awareness**: Standardized auditory and visual prompt items covering initial sound identification, final sound identification, rhyming, sound blending, and phoneme deletion.

---

## 2. Technology Architecture

```
                    +---------------------------+
                    |    Browser Web Client     |
                    | (React 19, Tailwind CSS,  |
                    |  Web Audio MediaRecorder) |
                    +-------------+-------------+
                                  |
                                  | REST API / Range Streaming
                                  v
                    +---------------------------+
                    |    Express.js Backend     |
                    | (TypeScript, tsx engine)  |
                    +-----+---------------+-----+
                          |               |
             SQL Queries  |               |  Multipart Upload
                          v               v
             +--------------------+ +--------------------+
             |  Persistent SQLite | |  Raw Audio Vault   |
             | (/data/research.   | | (/data/audio/      |
             |   sqlite via Wasm) | |  <study>/<part>/   |
             | - ACID schema      | |  <ses>/<rec>.webm) |
             | - Audit trails     | | - SHA-256 checksum |
             | - Provenance locks | | - HTTP 206 range   |
             +--------------------+ +---------+----------+
                          |                   |
                          +---------+---------+
                                    |
                                    v
                     +-----------------------------+
                     | Future Acoustic Analysis    |
                     | Integration Layer           |
                     | (Speech rate, pause counts, |
                     |  provisional estimates)     |
                     +--------------+--------------+
                                    |
                                    v
                     +-----------------------------+
                     | Researcher Human Review     |
                     | & Verification Interface    |
                     | (Never overwrites auto/raw) |
                     +-----------------------------+
```

---

## 3. Strict Research Constraints & Privacy Protections

1. **Coded Participant Identifiers**: All participants are identified strictly by anonymized research codes (e.g., `C001`, `C002`). The platform rejects child names, parent names, phone numbers, home addresses, and emails.
2. **Institutional & Parental Ethics Gate**: Recording cannot begin until the examiner verifies that institutional review board (IRB) ethics approval and signed parental research authorization are confirmed.
3. **Stimulus Pack Immutability**: All stimuli are data-driven and versioned. The active development pack is clearly labeled:
   `DEVELOPMENT DATA — NOT VALIDATED RESEARCH MATERIAL`. Sessions lock the stimulus pack version used during administration.
4. **Duration vs. Latency Separation**: Microphone recording duration is stored in a separate column from stimulus-response latency (time from stimulus presentation to child vocal onset).
5. **Non-Destructive Human Verification**: Automatic acoustic feature estimates are never overwritten when an examiner corrects or verifies a value; both values and audit trails are preserved in separate columns.

---

## 4. Quick Start & Development Setup

### Prerequisites
- Node.js 18+ (tested on Node.js 22 LTS)
- npm or bun

### Installation & Server Launch
```bash
# 1. Install dependencies
npm install

# 2. Run the automated integration test suite
npm run test

# 3. Start development server (Port 3000)
npm run dev
```

The application will be accessible at: `http://localhost:3000`

### Pre-configured Examiner Credentials
- **Username:** `researcher@school.edu`
- **Password:** `ResearchPass123!`

---

## 5. API Reference

### Authentication
- `POST /api/auth/login`: Authenticate examiner with username and password.
- `GET /api/auth/me`: Retrieve active researcher profile.
- `POST /api/auth/logout`: Terminate session.

### Studies
- `GET /api/studies`: List all studies with participant and session statistics.
- `POST /api/studies`: Create a new study protocol.
- `PUT /api/studies/:id`: Update study metadata or toggle archive status.

### Participants (Coded Cohort)
- `GET /api/participants`: Filterable participant list (by study or search).
- `POST /api/participants`: Register a coded participant (PII strictly forbidden).
- `POST /api/participants/:id/authorize`: Record IRB protocol consent verification.

### Sessions & Tasks
- `GET /api/sessions`: List research sessions.
- `POST /api/sessions`: Create new session with ethics authorization check.
- `PUT /api/sessions/:id/status`: Update session status (`NOT_STARTED` -> `IN_PROGRESS` -> `COMPLETED`).
- `POST /api/sessions/:id/reopen`: Reopen a completed session with mandatory justification audit log.
- `GET /api/tasks`: Catalog of all 7 standardized tasks (T01 - T07).
- `GET /api/stimulus/packs`: List versioned stimulus packs.
- `POST /api/stimulus/packs/import`: Import new JSON stimulus pack with schema validation.

### Audio & Recordings
- `POST /api/recordings/upload`: Upload raw audio blob with latency and duration metadata.
- `GET /api/recordings/:id/audio`: Stream audio with HTTP 206 Partial Content range support.
- `POST /api/recordings/:id/analyze`: Trigger acoustic feature extraction pipeline.

### Verification & Review
- `GET /api/responses`: List trial responses for verification.
- `PUT /api/responses/:id/review`: Save examiner verified values, notes, and status.

### Exports
- `GET /api/export/csv`: Download RFC 4180 CSV with provenance manifest header.
- `GET /api/export/xlsx`: Download multi-sheet Excel workbook (`Research_Data`, `Export_Manifest`, `Studies_Metadata`, `Tasks_Codebook`).

### Health & Monitoring
- `GET /health`: Health probe reporting uptime and version.
- `GET /ready`: Readiness probe verifying SQLite database and audio storage accessibility.

---

## 6. Testing

The repository includes an automated test suite verifying all system subsystems:
```bash
npm run test
```

Tested subsystems:
- SQLite database initialization & schema migrations
- Researcher authentication & PBKDF2 HMAC token signing
- Coded participant creation & unique constraint enforcement
- Session lifecycle state transitions & controlled reopening
- Audio file storage persistence & SHA-256 checksums
- Acoustic feature extraction pipeline
- Human researcher verification separation
- RFC 4180 CSV export generation
- Multi-sheet XLSX workbook generation
