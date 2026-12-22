export const LOCAL_SEARCH_PROVIDER = "local";
export const localSearchAdapter = {
    name: LOCAL_SEARCH_PROVIDER,
    search({ query, pages }) {
        const normalizedQuery = query.trim().toLowerCase();
        if (!normalizedQuery)
            return pages;
        return pages.filter((page) => [page.title, page.url, page.description]
            .filter(Boolean)
            .some((value) => value.toLowerCase().includes(normalizedQuery)));
    },
};
/**
 * Resolve the configured search provider to an implementation available in
 * the default theme. External indexes can be added later without changing
 * the configuration contract or leaving the search dialog non-functional.
 */
export function resolveSearchProvider(search) {
    const configuredProvider = search?.provider;
    if (configuredProvider && typeof configuredProvider !== "string") {
        return {
            requested: configuredProvider.name,
            active: configuredProvider.name,
            fallback: false,
            implementation: configuredProvider,
        };
    }
    const requested = configuredProvider?.trim() || LOCAL_SEARCH_PROVIDER;
    return {
        requested,
        active: LOCAL_SEARCH_PROVIDER,
        fallback: requested !== LOCAL_SEARCH_PROVIDER,
        implementation: localSearchAdapter,
    };
}
export function searchPages(provider, query, pages) {
    return provider.implementation.search({ query, pages });
}
