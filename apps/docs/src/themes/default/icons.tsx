import { icons } from "virtual:folio-icons";
function toComponentName(name) {
    return name
        .split(/[-_\s]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("");
}
export function resolveDefaultIcon(name) {
    if (!name)
        return undefined;
    const icon = icons[toComponentName(name)];
    return icon;
}
