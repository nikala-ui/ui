import { type Component } from "solid-js";
import type { SidebarItem } from "@nikala-ui/folio";
export interface SidebarTreeProps {
    tree: SidebarItem[];
    currentUrl?: string;
}
export declare const SidebarTree: Component<SidebarTreeProps>;
