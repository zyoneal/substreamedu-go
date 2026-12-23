/** Complete onboarding after the dictionary confirms a new or existing word. */
export function confirmWordSave() {
    try {
        localStorage.setItem('substreamedu_onboarding_completed', 'true');
    } catch {
        // The current page can still complete onboarding when storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent('substreamedu:onboarding_completed'));
}
