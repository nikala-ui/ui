import { algoliaAdapter } from "@nikala-ui/folio-algolia";

export default {
	title: "My Project Docs",
	description: "Documentation built with Folio and SolidJS",
	favicon: "/favicon.ico",
	contentDir: "docs",
	css: "src/index.css",
  repository: {
    url: "https://github.com/nikala-ui/ui",
    branch: "main",
    rootDir: "",
  },
	home: {
		layout: "landing",
		showSidebar: false,
		showNavbar: true,
		showBreadcrumbs: false,
		showToc: false,
		showPager: false,
	},
	theme: { path: "./src/themes/default" },
	navigation: {
		layout: "sidebar",
		navbar: [
      { title: "Home", href: "/" },
      { title: "Docs", href: "/introduction" },
      // { title: "Desktop", href: "/docs/desktop" },
      // { title: "Components", href: "/docs/components" },
      // { title: "Hooks", href: "/docs/hooks" },
      { title: "MCP", href: "/mcp" },
    ],
		sidebar: {
			nav: "auto",
			header: true,
			footer: false,
			headerSubtitle: "Documentation",
			footerText: "Documentation",
      promo: {
        title: "Build with Folio",
        description: "Folio is a production-ready, file-based documentation engine for SolidJS. Build fast, elegant documentation sites with MDX, SSR, syntax highlighting, search, customizable navigation, and themeable layouts.",
        href: "https://folio.nikala.dev",
        cta: "Explore Folio",
      },
		},
	},
  search: {
    enabled: true,
    provider: algoliaAdapter,
  },
  shiki: {
    themes: {
      light: "github-light",
      dark: "github-dark",
    },
  },
  pageActions: {
    ai: [
      {
        name: "ChatGPT",
        url: "https://chatgpt.com/?q={prompt}",
        prompt: "You are my documentation companion. I’m reading ‘{title}’ at {url}. Teach me how to use this page in a practical way: explain the core idea, show an idiomatic example, point out common mistakes, and help debug problems using the documented APIs and conventions.",
      },
      {
        name: "Claude",
        url: "https://claude.ai/new?q={prompt}",
        prompt: "You are my documentation companion. I’m reading ‘{title}’ at {url}. Teach me how to use this page in a practical way: explain the core idea, show an idiomatic example, point out common mistakes, and help debug problems using the documented APIs and conventions.",
      },
      {
        name: "v0",
        url: "https://v0.dev/chat?q={prompt}",
        prompt: "You are my documentation companion. I’m reading ‘{title}’ at {url}. Teach me how to use this page in a practical way: explain the core idea, show an idiomatic example, point out common mistakes, and help debug problems using the documented APIs and conventions.",
      },
    ],
  },
};
