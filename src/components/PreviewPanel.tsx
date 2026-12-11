import { useCallback, useEffect, useState, useMemo, useRef } from "react";
import {
  SandpackCodeEditor,
  SandpackLayout,
  SandpackPreview,
  SandpackProvider,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { useAppContext } from "../context/AppContext";
import { detectDependencies } from "@/src/utils/sandpackUtils";
import SandpackErrorMonitor from "@/src/components/SandpackErrorMonitor";

type ProjectFiles = Record<string, string | { content?: string }>;

type LiveFiles = Record<string, string>;

type PreviewPanelProps = {
  project: {
    id: string;
    files: ProjectFiles;
  };
  activeFile: string;
  showCode: boolean;
};

type SandpackFileWatcherProps = {
  onLiveFilesChange: (files: LiveFiles) => void;
};

// Watches for file edits inside Sandpack editor and saves changes to DB & live state
function SandpackFileWatcher({ onLiveFilesChange }: SandpackFileWatcherProps) {
  const { sandpack } = useSandpack();
  const { files } = sandpack;

  const { activeProject, updateProjectFiles } = useAppContext();

  const activeProjectRef = useRef(activeProject);
  const lastFilesSignatureRef = useRef("");

  useEffect(() => {
    activeProjectRef.current = activeProject;
  }, [activeProject]);

  useEffect(() => {
    const updatedFiles: LiveFiles = {};

    for (const [path, fileObj] of Object.entries(files)) {
      updatedFiles[path] = fileObj.code;
    }

    // Create a stable signature of file paths and contents
    const signature = JSON.stringify(
      Object.entries(updatedFiles).sort(([a], [b]) => a.localeCompare(b)),
    );

    // Prevent repeated updates for identical Sandpack files
    if (signature === lastFilesSignatureRef.current) {
      return;
    }

    lastFilesSignatureRef.current = signature;

    const project = activeProjectRef.current;

    if (!project) return;

    let hasChanges = false;

    for (const [path, fileCode] of Object.entries(updatedFiles)) {
      const originalContent =
        typeof project.files[path] === "string"
          ? project.files[path]
          : project.files[path]?.content;

      if (originalContent !== fileCode) {
        hasChanges = true;
        break;
      }
    }

    onLiveFilesChange(updatedFiles);

    if (hasChanges) {
      updateProjectFiles(updatedFiles);
    }
  }, [files, onLiveFilesChange, updateProjectFiles]);

  return null;
}

const PreviewPanel = ({ project, activeFile, showCode }: PreviewPanelProps) => {
  const [showErrorOverlay, setShowErrorOverlay] = useState(true);
  // Keep local state of files that updates as user types
  const [liveFiles, setLiveFiles] = useState(project.files);

  useEffect(() => {
    setLiveFiles(project.files);
  }, [project.id, project.files]);

  const handleLiveFilesChange = useCallback((newFiles: LiveFiles) => {
    setLiveFiles((prev) => {
      const prevPaths = Object.keys(prev);
      const newPaths = Object.keys(newFiles);

      // Check if the file count changed
      if (prevPaths.length !== newPaths.length) {
        return newFiles;
      }

      // Check if any file content changed
      for (const path of newPaths) {
        const previousContent =
          typeof prev[path] === "string"
            ? prev[path]
            : (prev[path]?.content ?? "");

        if (previousContent !== newFiles[path]) {
          return newFiles;
        }
      }

      // No changes: prevent another state update
      return prev;
    });
  }, []);

  // Convert liveFiles to Sandpack format
  const sandpackFiles = useMemo<
    Record<string, { code: string; active: boolean }>
  >(() => {
    const spFiles: Record<string, { code: string; active: boolean }> = {};

    for (const [path, content] of Object.entries(liveFiles)) {
      const fileCode =
        typeof content === "string" ? content : (content.content ?? "");

      spFiles[path] = {
        code: fileCode,
        active: path === activeFile,
      };
    }

    return spFiles;
  }, [liveFiles, activeFile]);

  // Detect dependencies from import statements using liveFiles
  const dependencies = useMemo(() => {
    const files: Record<string, string> = {};

    for (const [path, content] of Object.entries(liveFiles)) {
      files[path] =
        typeof content === "string" ? content : (content.content ?? "");
    }

    return detectDependencies(files);
  }, [liveFiles]);

  const filePaths = Object.keys(liveFiles);

  const hasJavaScriptEntry = filePaths.some((path) =>
    /(^|\/)App\.(js|jsx)$/i.test(path),
  );

  const isTypeScriptProject =
    !hasJavaScriptEntry && filePaths.some((path) => /\.(ts|tsx)$/i.test(path));

  return (
    <div className="flex h-full min-h-0 w-full  overflow-hidden bg-[#09090b]">
      <SandpackProvider
        key={project.id}
        template={isTypeScriptProject ? "react-ts" : "react"}
        files={sandpackFiles}
        customSetup={{
          dependencies: {
            ...dependencies,
            "@babel/core": "7.29.17",
            "@babel/runtime": "7.29.17",
          },
        }}
        options={{
          externalResources: [
            "https://cdn.tailwindcss.com",
            "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
          ],
          classes: {
            "sp-wrapper": "sp-wrapper",
            "sp-layout": "sp-layout",
            "sp-preview": "sp-preview",
          },
          logLevel: 0,
        }}
        theme={{
          colors: {
            surface1: "#09090b",
            surface2: "#111113",
            surface3: "#18181b",
            clickable: "#a1a1aa",
            base: "#09090b",
            disabled: "#52525b",
            hover: "white",
            accent: "#e4e4e7",
            error: "#ef4444",
            errorSurface: "#450a0a",
          },
          font: {
            body: "Inter, system-ui, sans-serif",
            mono: "'Geist Mono', ui-monospace, monospace",
            size: "13px",
            lineHeight: "1.6",
          },
        }}
        style={{ width: "100%" }}
      >
        <SandpackFileWatcher onLiveFilesChange={handleLiveFilesChange} />
        <SandpackErrorMonitor onErrorChange={setShowErrorOverlay} />
        <SandpackLayout
          style={{
            display: "flex",
            flexDirection: "row",
            flexWrap: "nowrap",
            height: "100%",
            width: "100%",
            minHeight: 0,
            borderRadius: 0,
            background: "#09090b",
            overflow: "hidden",
          }}
        >
          {showCode && (
            <SandpackCodeEditor
              showTabs
              showLineNumbers
              showInlineErrors
              wrapContent
              style={{
                height: "100%",
                flex: showCode ? "0 0 50%" : "0 0 0%",
                minWidth: 0,
              }}
            />
          )}

          <SandpackPreview
            showNavigator={false}
            showRefreshButton
            showOpenInCodeSandbox={false}
            showSandpackErrorOverlay={showErrorOverlay}
            style={{
              height: "100%",
              flex: showCode ? "1 1 50%" : "1 1 100%",
              width: showCode ? "50%" : "100%",
              minWidth: 0,
            }}
          />
        </SandpackLayout>
      </SandpackProvider>
    </div>
  );
};

export default PreviewPanel;
