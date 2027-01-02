/**
 * Běží kód v nainstalované aplikaci pro Android? Most `window.Capacitor` vkládá nativní část, takže
 * nástěnný dashboard kvůli tomu nemusí načítat knihovnu Capacitoru.
 */
export function isNativeApp(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}
