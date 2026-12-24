import { FolderOpen, FileText, Download, Music2, Image, Video, Network, UserRound } from "lucide-react";

export const START_FOLDERS = [
  { id: "explorer", icon: FolderOpen, target: "explorer", label: "folder.explorer" },
  { id: "documents", icon: FileText, target: "documents", label: "folder.documents" },
  { id: "downloads", icon: Download, target: "downloads", label: "folder.downloads" },
  { id: "music", icon: Music2, target: "music", label: "folder.music" },
  { id: "pictures", icon: Image, target: "pictures", label: "folder.pictures" },
  { id: "videos", icon: Video, target: "videos", label: "folder.videos" },
  { id: "network", icon: Network, target: "network", label: "folder.network" },
  { id: "personal", icon: UserRound, target: "personal", label: "folder.personal" },
] as const;

export const DEFAULT_START_FOLDERS = ["downloads"];
