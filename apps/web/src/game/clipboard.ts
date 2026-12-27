/**
 * Copies text to the clipboard and says whether it worked. The modern clipboard needs a secure page (https or
 * localhost), so over plain http on a local network, or in an old browser, it falls back to the older way.
 * Returns false when both fail, so the screen can show the text to be copied by hand.
 */
export async function copyText(text: string): Promise<boolean> {
    try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // fall through to the older way
    }
    try {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(field);
        return ok;
    } catch {
        return false;
    }
}
