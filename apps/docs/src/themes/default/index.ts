// packages/docs/src/themes/default/index.ts
export * from "./layout";
export * from "./navbar";
export * from "./sidebar";
export * from "./content/table-of-contents";
export * from "./content/breadcrumbs";
export * from "./content/pager";
export * from "./overlays/search-dialog";
import { DocsLayout } from "./layout";
import { DocsNavbar } from "./navbar";
import { DocsSidebar } from "./sidebar";
import { DocsTableOfContents } from "./content/table-of-contents";
import { DocsBreadcrumbs } from "./content/breadcrumbs";
import { DocsPager, DocsPagination } from "./content/pager";
import { DocsSearchDialog } from "./overlays/search-dialog";
import { ThemeProvider } from "@/providers/theme-provider";
export const defaultTheme = {
    name: "default",
    Provider: ThemeProvider,
    Layout: DocsLayout,
    Navbar: DocsNavbar,
    Sidebar: DocsSidebar,
    TableOfContents: DocsTableOfContents,
    Breadcrumbs: DocsBreadcrumbs,
    Pagination: DocsPagination,
    Pager: DocsPager,
    SearchDialog: DocsSearchDialog,
};
export default defaultTheme;
