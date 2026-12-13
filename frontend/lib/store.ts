// Unde ținem utilizatorul logat în browser (folosit de lib/auth și lib/api)
export const USER_KEY = "aat-user";
export const AUTH_EVENT = "aat-auth";
// Starea meniului lateral (coordonator, conducere); lipsă = valoarea implicită (deschis pe ecrane late)
export const MENIU_KEY = "aat-meniu-deschis";

export function clearStoredUser() {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // stocare indisponibilă (ex. navigare privată strictă)
  }
  window.dispatchEvent(new Event(AUTH_EVENT));
}
