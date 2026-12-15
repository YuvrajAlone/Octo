# OCTO — AI Website Builder

> Turn your ideas into websites with AI.
>
> Build, preview, and customize websites using natural language.

---

## Overview

**OCTO** is an AI-powered website builder that transforms natural language prompts into functional websites.

Instead of manually writing every component, users can describe their ideas and let OCTO generate the website's code. Users can preview the generated website, explore its source code, and continue refining their projects through AI-powered conversations.

OCTO is designed to make website creation more accessible, whether you're a developer looking to accelerate your workflow or someone bringing a new idea to life.

## Features

- **AI Website Generation** — Generate websites from natural language prompts.
- **AI-Powered Editing** — Refine and modify existing websites through conversational instructions.
- **Live Preview** — Preview generated websites directly inside the workspace.
- **Code View** — Inspect the source code of generated projects.
- **Project Management** — Create, access, and manage your website projects.
- **File Management** — Navigate through generated project files.
- **User Authentication** — Secure user authentication and project access.
- **Project Download** — Download generated website code.
- **Responsive Workspace** — A modern workspace for building and managing websites.

## Tech Stack

| Technology      | Purpose                          |
| --------------- | -------------------------------- |
| Next.js 16      | Full-stack application framework |
| React 19        | UI development                   |
| TypeScript      | Type safety                      |
| Tailwind CSS 4  | Styling                          |
| Clerk           | Authentication                   |
| Drizzle ORM     | Database ORM                     |
| Neon PostgreSQL | Database                         |
| LangChain       | AI integration                   |
| OpenAI          | AI-powered code generation       |
| Sandpack        | Live code preview                |
| Inngest         | Clerk user synchronization       |
| Zod             | Schema validation                |
| Lucide React    | Icons                            |
| Vercel          | Deployment                       |

## Architecture

OCTO follows a full-stack architecture where the frontend communicates with backend API routes to manage projects and AI generation.

```text
User Prompt
    |
    v
Next.js Application
    |
    v
Backend API Routes
    |
    +---- Clerk Authentication
    |
    +---- Drizzle ORM --------> Neon PostgreSQL
    |
    +---- AI Generation
              |
              +---- LangChain
              |
              +---- OpenAI
                      |
                      v
              Generated Project Files
                      |
                      v
              Sandpack Live Preview
```

## Getting Started

Follow these steps to run OCTO locally.

### Prerequisites

Make sure you have installed:

- [Node.js](https://nodejs.org/)
- [npm](https://www.npmjs.com/)
- A [Clerk](https://clerk.com/) account
- A [Neon](https://neon.tech/) PostgreSQL database
- An [OpenAI API](https://platform.openai.com/) key
- An [Inngest](https://www.inngest.com/) account

### 1. Clone the Repository

```bash
git clone https://github.com/YuvrajAlone/Octo.git
```

### 2. Navigate to the Project

```bash
cd Octo
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory.

Add your required credentials:

```env
DATABASE_URL=

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

OPENAI_API_KEY=

INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=
```

Fill in the values from your respective service dashboards. Ensure that the environment variable names match those used in your application.

### 5. Run the Development Server

```bash
npm run dev
```

Open the application:

[http://localhost:3000](http://localhost:3000)

### 6. Build for Production

```bash
npm run build
```

Start the production server:

```bash
npm run start
```

## Project Structure

```text
Octo/
├── drizzle/             # Database migrations
├── src/
│   ├── app/             # Next.js application and API routes
│   ├── components/      # UI components
│   ├── context/         # Application context
│   ├── lib/             # Utilities and integrations
│   └── ...
├── drizzle.config.ts    # Drizzle configuration
├── next.config.ts       # Next.js configuration
├── package.json         # Dependencies and scripts
├── tsconfig.json        # TypeScript configuration
└── README.md
```

## Deployment

OCTO is deployed on Vercel.

To deploy your own instance, configure the required environment variables in your deployment platform and deploy the application.

## Future Improvements

- More advanced AI code generation
- Additional framework support
- Improved website customization
- Enhanced project collaboration
- More flexible design controls

_Built with ❤️ and AI._
