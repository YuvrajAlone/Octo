"use client";

import {
  useMemo,
  useEffect,
  createContext,
  useContext,
  useState,
  type ReactNode,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import debounce from "lodash.debounce";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type ChatResponse = Project & {
  errors?: string[];
};

type PlannedFile = {
  path: string;
  description: string;
};

type Project = {
  id: string;
  name: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  files: Record<string, string | { content?: string }>;
  messages: Message[];
  ownerId: string;
  filesPlanned?: PlannedFile[];
  filesGenerated: string[];
  currentFile: string | null;
  error: string | null;
};

type AppContextType = {
  generatingProject: boolean;
  generateWebsite: (prompt: string) => Promise<void>;
  projects: Project[];
  getProjects: () => Promise<void>;
  loadingProjects: boolean;
  loadDeleteProject: string | null;
  deleteProject: (id: string) => Promise<void>;
  activeProject: Project | null;
  activeFile: string;
  setActiveFile: React.Dispatch<React.SetStateAction<string>>;
  loadingActiveProject: boolean;
  loadProject: (id: string, silent?: boolean) => Promise<boolean>;
  showCode: boolean;
  setShowCode: React.Dispatch<React.SetStateAction<boolean>>;
  chatLoading: boolean;
  handleChat: (prompt: string) => Promise<void>;
  updateProjectFiles: (files: Record<string, string>) => void;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppContextProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const router = useRouter();

  const clerkReady = isLoaded && isSignedIn && !!user?.id;

  const [chatLoading, setChatLoading] = useState(false);
  const [generatingProject, setGeneratingProject] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadDeleteProject, setLoadDeleteProject] = useState<string | null>(
    null,
  );
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [activeFile, setActiveFile] = useState("");
  const [loadingActiveProject, setLoadingActiveProject] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const generateWebsite = async (prompt: string) => {
    if (!clerkReady || !prompt.trim() || generatingProject) return;

    try {
      setGeneratingProject(true);

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to generate website");
      }

      const data: { id: string } = await response.json();

      router.push(`/workspace/${data.id}`);
    } catch (error) {
      console.error("Error generating website:", error);
    } finally {
      setGeneratingProject(false);
    }
  };

  const getProjects = async () => {
    if (!clerkReady) return;

    setLoadingProjects(true);

    try {
      const response = await fetch("/api/projects");

      if (!response.ok) {
        throw new Error("Failed to fetch projects");
      }

      const data = await response.json();

      setProjects(data);
    } catch (error) {
      console.error("Error loading recents:", error);
    } finally {
      setLoadingProjects(false);
    }
  };

  const deleteProject = async (id: string) => {
    if (!clerkReady) return;

    try {
      setLoadDeleteProject(id);

      const response = await fetch(`/api/projects/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete project");
      }

      setProjects((prev) => prev.filter((project) => project.id !== id));
    } catch (error) {
      console.error("Error deleting project:", error);
    } finally {
      setLoadDeleteProject(null);
    }
  };

  const loadProject = useCallback(
    async (id: string, silent = false): Promise<boolean> => {
      if (!clerkReady) return false;

      if (!silent) {
        setLoadingActiveProject(true);
        setActiveProject(null);
      }

      try {
        const response = await fetch(`/api/projects/${id}`);

        if (!response.ok) {
          throw new Error("Project not found");
        }

        const data = await response.json();
        setActiveProject(data);

        return true;
      } catch (error) {
        console.error("Failed to load project:", error);

        if (!silent) {
          setActiveProject(null);
        }

        return false;
      } finally {
        if (!silent) {
          setLoadingActiveProject(false);
        }
      }
    },
    [clerkReady],
  );

  useEffect(() => {
    if (!clerkReady || !activeProject?.id) return;

    const isOngoing =
      activeProject.status === "generating" ||
      activeProject.status === "pending" ||
      activeProject.status === "revising";

    if (isOngoing) {
      setChatLoading(true);

      const interval = setInterval(() => {
        loadProject(activeProject.id, true);
      }, 2000);

      return () => clearInterval(interval);
    } else {
      setChatLoading(false);
    }
  }, [clerkReady, activeProject?.id, activeProject?.status, loadProject]);

  const handleChat = async (prompt: string): Promise<void> => {
    const message = prompt.trim();

    if (!clerkReady || !activeProject || !message || chatLoading) return;

    setActiveProject((previous) =>
      previous
        ? {
            ...previous,
            messages: [
              ...(previous.messages ?? []),
              {
                role: "user",
                content: message,
              },
            ],
          }
        : previous,
    );

    setChatLoading(true);

    try {
      const response = await fetch(`/api/projects/${activeProject.id}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: message,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to update project");
      }

      const data: ChatResponse = await response.json();
      setActiveProject(data);
    } catch (error) {
      console.error("Revision request failed:", error);
    } finally {
      setChatLoading(false);
    }
  };

  const debouncedSave = useMemo(
    () =>
      debounce(async (files: Record<string, string>, id: string) => {
        if (!clerkReady) return;

        try {
          await fetch(`/api/projects/${id}/files`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ files }),
          });
        } catch (error) {
          console.error("Failed to auto-save files:", error);
        }
      }, 1000),
    [clerkReady],
  );

  useEffect(() => {
    return () => {
      debouncedSave.flush();
    };
  }, [debouncedSave]);

  const updateProjectFiles = (files: Record<string, string>) => {
    if (!clerkReady || !activeProject) return;

    debouncedSave(files, activeProject.id);
  };

  return (
    <AppContext.Provider
      value={{
        generatingProject,
        generateWebsite,
        projects,
        getProjects,
        loadingProjects,
        deleteProject,
        loadDeleteProject,
        activeProject,
        activeFile,
        setActiveFile,
        loadingActiveProject,
        loadProject,
        setShowCode,
        showCode,
        chatLoading,
        handleChat,
        updateProjectFiles,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);

  if (context === undefined) {
    throw new Error("useAppContext must be used within an AppContextProvider");
  }

  return context;
}
