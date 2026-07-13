# Implementation Plan - Personal Portfolio Update

This plan outlines the changes required to update the portfolio website templates from the previous placeholder profile ("Koushik Ahmed") to Koushik Botcha's actual resume details.

## Proposed Changes

### Component Configuration Updates
Updating the portfolio's core pages, layouts, and interactive terminals.

---

#### [MODIFY] [Hero.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/Hero.tsx)
- Change developer name from "Koushik Ahmed" to "Koushik Botcha".
- Replace the hero text to focus on Full-Stack development instead of Flutter/Mobile.
- Update the mock editor (`Hero.md`) contents and live preview text to align with the professional summary.
- Update the AI copilot responses to return information about Koushik Botcha's TechOptima intern experience, projects (DevPulse, MedTek, Airport Security), and contact links.

#### [MODIFY] [Projects.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/Projects.tsx)
- Replace mock projects with the three projects from the resume:
  1. **DevPulse – Developer Analytics Dashboard** (Node.js API aggregation, WebSocket, PostgreSQL, Supabase).
  2. **MedTek – Digital Healthcare Ecosystem** (Express.js, PostgreSQL, Gemini AI voice symptom triage, Mapbox GPS tracking).
  3. **Airport Security – Identity Verification System** (Flutter, Kotlin, NFC, Aadhaar XML API, Biometrics).
- Clean up categories, badges, and tech tags to match the resume exactly.

#### [MODIFY] [About.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/About.tsx)
- Update timeline enum (`milestones`) in Rust mock panel:
  - 2020: Started Civil Engineering (SRKR College, Bhimavaram)
  - 2024: Graduated B.Tech Civil Engineering
  - 2025: Software Development Intern (TechOptima Solutions)
  - 2026: DevPulse & MedTek Ecosystem Launch
- Update the bio string and location markers to fit full-stack development in Hyderabad.

#### [MODIFY] [Stack.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/Stack.tsx)
- Update technology categorizations under:
  - `core_engineering` (Languages & Frontend): JavaScript, SQL, Dart, Kotlin, Python, React (learning).
  - `intelligence` (Real-Time & AI): Google Gemini AI, TensorFlow Lite, WebSocket, WebRTC, Speech-to-Text, Socket.IO.
  - `systems` (Backend & Cloud): Node.js, Express.js, PostgreSQL, Supabase/Firebase, RESTful Web APIs, Docker, GitHub Actions.

#### [MODIFY] [StackVisualizer.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/StackVisualizer.tsx)
- Update visualizer nodes to match the updated categories and skill lists in `Stack.tsx`.
- Change central node label from "K.AHMED" to "K.BOTCHA".

#### [MODIFY] [Contact.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/Contact.tsx)
- Replace email address `hello@koushik.dev` with `nanikoushik96@gmail.com`.
- Replace github username `koushik-ahmed` with `notkoushik`.
- Replace linkedin username `koushik-ahmed` with `koushik-botcha`.
- Update standard copyright and references to Koushik Botcha.

#### [MODIFY] [ContactVisualizer.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/ContactVisualizer.tsx)
- Update the interactive node label addresses for email, GitHub, and LinkedIn.

#### [MODIFY] [Sidebar.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/Sidebar.tsx)
- Update name from "Koushik Ahmed" to "Koushik Botcha".
- Change description to highlight full-stack and backend experience.

#### [MODIFY] [SidebarViews.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/SidebarViews.tsx)
- Update the mock search matches and files tree metadata in the explorer view (e.g. mock email, mock milestones) to match the new resume configuration.

#### [MODIFY] [BootScreen.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/BootScreen.tsx)
- Update initial sequence line "Connecting to Koushik Ahmed's core server..." to "Connecting to Koushik Botcha's core server...".

#### [MODIFY] [DockedConsole.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/DockedConsole.tsx)
- Update `about`, `projects`, and `socials` console response texts to align with Koushik Botcha's credentials.

#### [MODIFY] [ActivityBar.tsx](file:///d:/Update_profile/Portfolio_design_2/Personal%20Portfolio%20Website%20Design/src/app/components/ActivityBar.tsx)
- Change tooltip from "Profile (Koushik Ahmed)" to "Profile (Koushik Botcha)".

---

## Verification Plan

### Manual Verification
- Run the local Vite dev server and check each page to ensure there are no compilation errors or layout breakages.
- Check that interactive elements (AI Copilot queries, Docked Console commands, Contact buttons, and Stack hover visualizers) correctly display the updated details.
