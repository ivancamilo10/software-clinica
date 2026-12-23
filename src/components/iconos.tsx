/**
 * Íconos de la aplicación: dibujos de Akar Icons (https://akaricons.com), © Arturo Wibawa, licencia MIT.
 * Se copian sólo los que se usan porque el paquete npm se descarga entero (500 KB). Cada nombre dice para qué sirve;
 * el dibujo se elige al final del archivo.
 */
import type { ReactNode, SVGProps } from "react";

export type PropsIcono = SVGProps<SVGSVGElement> & { size?: number };

function icono(dibujo: ReactNode) {
  return function Icono({ size = 24, ...resto }: PropsIcono) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden={resto["aria-label"] ? undefined : true} {...resto}>
        {dibujo}
      </svg>
    );
  };
}

/* ───────────── Dibujos de Akar ───────────── */

const akarArrowCounterClockwise = <><path d="M4.266 16.06a8.923 8.923 0 0 0 3.915 3.978 8.706 8.706 0 0 0 5.471.832 8.796 8.796 0 0 0 4.887-2.64 9.067 9.067 0 0 0 2.388-5.079 9.137 9.137 0 0 0-1.044-5.53 8.904 8.904 0 0 0-4.068-3.815 8.7 8.7 0 0 0-5.5-.608c-1.85.401-3.367 1.313-4.62 2.755-.152.16-.736.806-1.22 1.781" /><path d="M8.931 7.813l-5.04.907L3 3.59" /></>;
const akarArrowCycle = <><path d="M22 12c0 6-4.39 10-9.806 10C7.792 22 4.24 19.665 3 16" /><path d="M2 12C2 6 6.39 2 11.806 2 16.209 2 19.76 4.335 21 8" /><path d="M7 17l-4-1-1 4" /><path d="M17 7l4 1 1-4" /></>;
const akarArrowLeft = <><path d="M11 5l-7 7 7 7" /><path d="M4 12h16" /></>;
const akarArrowRepeat = <><path d="M18 2l3 3-3 3" /><path d="M6 22l-3-3 3-3" /><path d="M21 5H10a7 7 0 0 0-7 7" /><path d="M3 19h11a7 7 0 0 0 7-7" /></>;
const akarArrowRight = <><path d="M4 12h16" /><path d="M13 5l7 7-7 7" /></>;
const akarArrowUpRight = <><path d="M18 6L6 18" /><path d="M8 6h10v10" /></>;
const akarBackspace = <><path d="M17 15l-6-6m6 0l-6 6" /><path d="M7.4 4.8A2 2 0 0 1 9 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9a2 2 0 0 1-1.6-.8l-4.5-6a2 2 0 0 1 0-2.4l4.5-6z" /></>;
const akarBank = <><path d="M20 11V8l-8-5-8 5v3h16z" /><path d="M3 21h18" /><path d="M5 20v-5h2" /><path d="M17 20v-5h2" /><path d="M11 20v-5h2" /></>;
const akarBell = <><path d="M12.721 5.003L11.255 5c-3.344-.008-6.247 2.709-6.27 6v3.79c0 .79-.1 1.561-.531 2.218l-.287.438C3.73 18.11 4.2 19 4.985 19h14.03c.785 0 1.254-.89.818-1.554l-.287-.438c-.43-.657-.531-1.429-.531-2.219v-3.788c-.04-3.292-2.95-5.99-6.294-5.998z" /><path d="M15 19a3 3 0 1 1-6 0" /><path d="M12 2a2 2 0 0 1 2 2v1h-4V4a2 2 0 0 1 2-2z" /></>;
const akarBlock = <><circle cx="12" cy="12" r="10" /><path d="M5 19L19 5" /></>;
const akarBookOpen = <><path d="M2 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6z" /><path d="M12 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6z" /></>;
const akarCalendar = <><rect x="2" y="4" width="20" height="18" rx="4" /><path d="M8 2v4" /><path d="M16 2v4" /><path d="M2 10h20" /></>;
const akarCamera = <><path d="M6.233 5.834l.445-2.226A2 2 0 0 1 8.64 2h6.72a2 2 0 0 1 1.962 1.608l.445 2.226a1.879 1.879 0 0 0 1.387 1.454A3.758 3.758 0 0 1 22 10.934V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-7.066a3.758 3.758 0 0 1 2.846-3.646 1.879 1.879 0 0 0 1.387-1.454z" /><circle cx="12" cy="14" r="4" /><path d="M11 6h2" /></>;
const akarChatBubble = <><path d="M14 19c3.771 0 5.657 0 6.828-1.172C22 16.657 22 14.771 22 11c0-3.771 0-5.657-1.172-6.828C19.657 3 17.771 3 14 3h-4C6.229 3 4.343 3 3.172 4.172 2 5.343 2 7.229 2 11c0 3.771 0 5.657 1.172 6.828.653.654 1.528.943 2.828 1.07" /><path d="M14 19c-1.236 0-2.598.5-3.841 1.145-1.998 1.037-2.997 1.556-3.489 1.225-.492-.33-.399-1.355-.212-3.404L6.5 17.5" /></>;
const akarChatDots = <><path d="M14 19c3.771 0 5.657 0 6.828-1.172C22 16.657 22 14.771 22 11c0-3.771 0-5.657-1.172-6.828C19.657 3 17.771 3 14 3h-4C6.229 3 4.343 3 3.172 4.172 2 5.343 2 7.229 2 11c0 3.771 0 5.657 1.172 6.828.653.654 1.528.943 2.828 1.07" /><path d="M12 11v.01" /><path d="M8 11v.01" /><path d="M16 11v.01" /><path d="M14 19c-1.236 0-2.598.5-3.841 1.145-1.998 1.037-2.997 1.556-3.489 1.225-.492-.33-.399-1.355-.212-3.404L6.5 17.5" /></>;
const akarCheck = <><path d="M4 12l6 6L20 6" /></>;
const akarCheckBox = <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M9 12l2.25 2L15 10" /></>;
const akarCheckIn = <><path d="M12 2a6 6 0 0 0-6 6c0 1.419.302 2.348 1.125 3.375L12 17l4.875-5.625C17.698 10.348 18 9.419 18 8a6 6 0 0 0-6-6z" /><path d="M5 15.143C3.149 15.87 2 16.881 2 18c0 2.21 4.477 4 10 4s10-1.79 10-4c0-1.119-1.149-2.13-3-2.857" /><circle cx="12" cy="8" r="1" /></>;
const akarChevronDown = <><path d="M4 9l8 8 8-8" /></>;
const akarChevronLeft = <><path d="M15 4l-8 8 8 8" /></>;
const akarChevronRight = <><path d="M8 4l8 8-8 8" /></>;
const akarCircleCheck = <><path d="M8 12.5l3 3 5-6" /><circle cx="12" cy="12" r="10" /></>;
const akarCircleX = <><path d="M15 15L9 9m6 0l-6 6" /><circle cx="12" cy="12" r="10" /></>;
const akarClipboard = <><path d="M15.5 4H18a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2.5" /><path d="M8.621 3.515A2 2 0 0 1 10.561 2h2.877a2 2 0 0 1 1.94 1.515L16 6H8l.621-2.485z" /><path d="M9 12h6" /><path d="M9 16h6" /></>;
const akarClock = <><circle cx="12" cy="12" r="10" /><path d="M15 16l-2.414-2.414A2 2 0 0 1 12 12.172V6" /></>;
const akarCloudUpload = <><path d="M12 12v9m0-9l-2.5 2m2.5-2l2.5 2" /><path d="M5.034 9.117A4.002 4.002 0 0 0 6 17h1" /><path d="M15.83 7.138a5.5 5.5 0 0 0-10.796 1.98S5.187 10 5.5 10.5" /><path d="M17 17a5 5 0 1 0-1.17-9.862L14.5 7.5" /></>;
const akarCoin = <><ellipse cx="9.5" cy="10" rx="9.5" ry="10" transform="matrix(-1 0 0 1 20 2)" /><path d="M13 8.8a3.583 3.583 0 0 0-2.25-.8C8.679 8 7 9.79 7 12s1.679 4 3.75 4c.844 0 1.623-.298 2.25-.8" /><path d="M10 2c4.333 0 13 1 13 10s-8.667 10-13 10" /></>;
const akarComputing = <><rect x="5" y="5" width="14" height="14" rx="2" /><path d="M8 5V2" /><path d="M16 5V3l1-1" /><path d="M16 22v-3" /><path d="M9 22v-3" /><path d="M5 8H2" /><path d="M22 8h-3" /><path d="M22 16h-3" /><path d="M5 16H3l-1 1" /></>;
const akarCreditCard = <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M12 10.016A2.794 2.794 0 0 0 9.857 9C8.28 9 7 10.343 7 12s1.28 3 2.857 3c.854 0 1.62-.393 2.143-1.016M17 12c0 1.657-1.28 3-2.857 3-1.578 0-2.857-1.343-2.857-3s1.279-3 2.857-3C15.72 9 17 10.343 17 12z" /></>;
const akarCross = <><path d="M20 20L4 4m16 0L4 20" /></>;
const akarDashboard = <><path d="M2 5a2 2 0 0 1 2-2h6v18H4a2 2 0 0 1-2-2V5z" /><path d="M14 3h6a2 2 0 0 1 2 2v5h-8V3z" /><path d="M14 14h8v5a2 2 0 0 1-2 2h-6v-7z" /></>;
const akarDoor = <><path d="M5 2h11a3 3 0 0 1 3 3v14a1 1 0 0 1-1 1h-3" /><path d="M5 2l7.588 1.518A3 3 0 0 1 15 6.459V20.78a1 1 0 0 1-1.196.98l-7.196-1.438A2 2 0 0 1 5 18.36V2z" /><path d="M12 12v2" /></>;
const akarDownload = <><path d="M12 15V3m0 12l-4-4m4 4l4-4" /><path d="M2 17l.621 2.485A2 2 0 0 0 4.561 21H19.439a2 2 0 0 0 1.94-1.515L22 17" /></>;
const akarDraft = <><path d="M13.5 6v4H16m-1.315-8H10a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.242a2 2 0 0 0-.602-1.43L16.083 2.57A2 2 0 0 0 14.685 2z" /><path d="M16 18v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2" /></>;
const akarEdit = <><path d="M16.474 5.408l2.118 2.117m-.756-3.982L12.109 9.27a2.118 2.118 0 0 0-.58 1.082L11 13l2.648-.53c.41-.082.786-.283 1.082-.579l5.727-5.727a1.853 1.853 0 1 0-2.621-2.621z" /><path d="M19 15v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3" /></>;
const akarEnvelope = <><path d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6z" /><path d="M2 8l7.501 6.001a4 4 0 0 0 4.998 0L22 8" /></>;
const akarEyeOpen = <><path d="M21.257 10.962c.474.62.474 1.457 0 2.076C19.764 14.987 16.182 19 12 19c-4.182 0-7.764-4.013-9.257-5.962a1.692 1.692 0 0 1 0-2.076C4.236 9.013 7.818 5 12 5c4.182 0 7.764 4.013 9.257 5.962z" /><circle cx="12" cy="12" r="3" /></>;
const akarEyeSlashed = <><path d="M6.873 17.129c-1.845-1.31-3.305-3.014-4.13-4.09a1.693 1.693 0 0 1 0-2.077C4.236 9.013 7.818 5 12 5c1.876 0 3.63.807 5.13 1.874" /><path d="M14.13 9.887a3 3 0 1 0-4.243 4.242" /><path d="M4 20L20 4" /><path d="M10 18.704A7.124 7.124 0 0 0 12 19c4.182 0 7.764-4.013 9.257-5.962a1.694 1.694 0 0 0-.001-2.078A22.939 22.939 0 0 0 19.57 9" /></>;
const akarFaceHappy = <><circle cx="12" cy="12" r="10" /><path d="M8 9.05v-.1" /><path d="M16 9.05v-.1" /><path d="M16 14c-.5 1.5-1.79 3-4 3s-3.5-1.5-4-3" /></>;
const akarFile = <><path d="M4 4v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.342a2 2 0 0 0-.602-1.43l-4.44-4.342A2 2 0 0 0 13.56 2H6a2 2 0 0 0-2 2z" /><path d="M9 13h6" /><path d="M9 17h3" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /></>;
const akarFlag = <><path d="M4 15h13.865a1 1 0 0 0 .768-1.64L15 9l3.633-4.36A1 1 0 0 0 17.865 3H4v18" /></>;
const akarGear = <><path d="M14 3.269C14 2.568 13.432 2 12.731 2H11.27C10.568 2 10 2.568 10 3.269v0c0 .578-.396 1.074-.935 1.286-.085.034-.17.07-.253.106-.531.23-1.162.16-1.572-.249v0a1.269 1.269 0 0 0-1.794 0L4.412 5.446a1.269 1.269 0 0 0 0 1.794v0c.41.41.48 1.04.248 1.572a7.946 7.946 0 0 0-.105.253c-.212.539-.708.935-1.286.935v0C2.568 10 2 10.568 2 11.269v1.462C2 13.432 2.568 14 3.269 14v0c.578 0 1.074.396 1.286.935.034.085.07.17.105.253.231.531.161 1.162-.248 1.572v0a1.269 1.269 0 0 0 0 1.794l1.034 1.034a1.269 1.269 0 0 0 1.794 0v0c.41-.41 1.04-.48 1.572-.249.083.037.168.072.253.106.539.212.935.708.935 1.286v0c0 .701.568 1.269 1.269 1.269h1.462c.701 0 1.269-.568 1.269-1.269v0c0-.578.396-1.074.935-1.287.085-.033.17-.068.253-.104.531-.232 1.162-.161 1.571.248v0a1.269 1.269 0 0 0 1.795 0l1.034-1.034a1.269 1.269 0 0 0 0-1.794v0c-.41-.41-.48-1.04-.249-1.572.037-.083.072-.168.106-.253.212-.539.708-.935 1.286-.935v0c.701 0 1.269-.568 1.269-1.269V11.27c0-.701-.568-1.269-1.269-1.269v0c-.578 0-1.074-.396-1.287-.935a7.755 7.755 0 0 0-.105-.253c-.23-.531-.16-1.162.249-1.572v0a1.269 1.269 0 0 0 0-1.794l-1.034-1.034a1.269 1.269 0 0 0-1.794 0v0c-.41.41-1.04.48-1.572.249a7.913 7.913 0 0 0-.253-.106C14.396 4.343 14 3.847 14 3.27v0z" /><path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" /></>;
const akarGift = <><rect x="3" y="8" width="18" height="14" rx="2" /><path d="M12 5a3 3 0 1 0-3 3" /><path d="M15 8a3 3 0 1 0-3-3" /><path d="M12 5v17" /><path d="M21 15H3" /></>;
const akarGrid = <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>;
const akarHealth = <><path d="M16 3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v5H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h5v5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-5h5a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-5V3z" /></>;
const akarHistory = <><path d="M4.266 16.06a8.923 8.923 0 0 0 3.915 3.978 8.706 8.706 0 0 0 5.471.832 8.795 8.795 0 0 0 4.887-2.64 9.067 9.067 0 0 0 2.388-5.079 9.135 9.135 0 0 0-1.044-5.53 8.903 8.903 0 0 0-4.069-3.815 8.7 8.7 0 0 0-5.5-.608c-1.85.401-3.366 1.313-4.62 2.755-.151.16-.735.806-1.22 1.781M7.5 8l-3.609.72L3 5m9 4v4l3 2" /></>;
const akarHomeAlt1 = <><path d="M21 19v-6.733a4 4 0 0 0-1.245-2.9L13.378 3.31a2 2 0 0 0-2.755 0L4.245 9.367A4 4 0 0 0 3 12.267V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" /><path d="M9 15a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6H9v-6z" /></>;
const akarImage = <><path d="M2 6a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6z" /><circle cx="8.5" cy="8.5" r="2.5" /><path d="M14.526 12.621L6 22h12.133A3.867 3.867 0 0 0 22 18.133V18c0-.466-.175-.645-.49-.99l-4.03-4.395a2 2 0 0 0-2.954.006z" /></>;
const akarKey = <><path d="M8 18l2-2h2l1.36-1.36a6.5 6.5 0 1 0-3.997-3.992L2 18v4h4l2-2v-2z" /><circle cx="17" cy="7" r="1" /></>;
const akarLinkOut = <><path d="M13.5 10.5L21 3" /><path d="M16 3h5v5" /><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" /></>;
const akarLocation = <><circle cx="12" cy="10" r="3" /><path d="M12 2a8 8 0 0 0-8 8c0 1.892.402 3.13 1.5 4.5L12 22l6.5-7.5c1.098-1.37 1.5-2.608 1.5-4.5a8 8 0 0 0-8-8z" /></>;
const akarLockOff = <><rect x="3" y="10" width="18" height="12" rx="2" /><path d="M6 10V5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v1" /></>;
const akarLockOn = <><rect x="3" y="10" width="18" height="12" rx="2" /><path d="M6 6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v4H6V6z" /></>;
const akarMicrophone = <><rect x="8" y="2" width="8" height="13" rx="4" /><path d="M18 16.292A7.98 7.98 0 0 1 12 19a7.98 7.98 0 0 1-6-2.708" /><path d="M12 19v3" /><path d="M10 22h4" /></>;
const akarMinus = <><path d="M20 12H4" /></>;
const akarMoney = <><path d="M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z" /><circle cx="12" cy="12" r="3" /><path d="M2 9v0a4 4 0 0 0 4-4v0" /><path d="M18 19v0a4 4 0 0 1 4-4v0" /></>;
const akarPaper = <><path d="M4 4v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.342a2 2 0 0 0-.602-1.43l-4.44-4.342A2 2 0 0 0 13.56 2H6a2 2 0 0 0-2 2z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /></>;
const akarPencil = <><path d="M4.333 16.048L16.57 3.81a2.56 2.56 0 0 1 3.62 3.619L7.951 19.667a2 2 0 0 1-1.022.547L3 21l.786-3.93a2 2 0 0 1 .547-1.022z" /><path d="M14.5 6.5l3 3" /></>;
const akarPeopleMultiple = <><circle cx="7" cy="6" r="3" /><path d="M10 13H5.818a3 3 0 0 0-2.964 2.537L2.36 18.69A2 2 0 0 0 4.337 21H9" /><path d="M21.64 18.691l-.494-3.154A3 3 0 0 0 18.182 13h-2.364a3 3 0 0 0-2.964 2.537l-.493 3.154A2 2 0 0 0 14.337 21h5.326a2 2 0 0 0 1.976-2.309z" /><circle cx="17" cy="6" r="3" /></>;
const akarPercentage = <><path d="M5 19L19 5" /><circle cx="7" cy="7" r="3" /><circle cx="17" cy="17" r="3" /></>;
const akarPerson = <><circle cx="12" cy="7" r="5" /><path d="M17 14h.352a3 3 0 0 1 2.976 2.628l.391 3.124A2 2 0 0 1 18.734 22H5.266a2 2 0 0 1-1.985-2.248l.39-3.124A3 3 0 0 1 6.649 14H7" /></>;
const akarPersonAdd = <><circle cx="12" cy="7" r="5" /><path d="M17 22H5.266a2 2 0 0 1-1.985-2.248l.39-3.124A3 3 0 0 1 6.649 14H7" /><path d="M19 14v4" /><path d="M17 16h4" /></>;
const akarPersonCross = <><circle cx="12" cy="7" r="5" /><path d="M17 22H5.266a2 2 0 0 1-1.985-2.248l.39-3.124A3 3 0 0 1 6.649 14H7" /><path d="M21 18l-3-3m3 0l-3 3" /></>;
const akarPhone = <><path d="M10.554 6.24L7.171 2.335c-.39-.45-1.105-.448-1.558.006L2.831 5.128c-.828.829-1.065 2.06-.586 3.047a29.207 29.207 0 0 0 13.561 13.58c.986.479 2.216.242 3.044-.587l2.808-2.813c.455-.455.456-1.174.002-1.564l-3.92-3.365c-.41-.352-1.047-.306-1.458.106l-1.364 1.366a.462.462 0 0 1-.553.088 14.557 14.557 0 0 1-5.36-5.367.463.463 0 0 1 .088-.554l1.36-1.361c.412-.414.457-1.054.101-1.465z" /></>;
const akarPlane = <><path d="M4 11l-2 4 3.408 1.363a4 4 0 0 1 2.229 2.229L9 22l4-2-1.21-2.42a2 2 0 0 1 .679-2.56L14 14l4 7 3-4-2.29-7.469.715-.714c1.412-1.412 2.71-3.682 1.075-5.317-1.635-1.635-3.91-.34-5.316 1.077l-.72.708L7 3 3 6l7 4-1.02 1.531a2 2 0 0 1-2.56.68L4 11z" /></>;
const akarPlay = <><path d="M6 4v16" /><path d="M20 12L6 20" /><path d="M20 12L6 4" /></>;
const akarPlus = <><path d="M12 20v-8m0 0V4m0 8h8m-8 0H4" /></>;
const akarReceipt = <><path d="M19 21H7a4 4 0 0 1-4-4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v13c0 1.657.343 3 2 3z" /><path d="M21 10a2 2 0 0 0-2-2h-2v10.5c0 1.38.62 2.5 2 2.5s2-1.12 2-2.5V10z" /><path d="M13 11H7" /><path d="M13 7H7" /><path d="M10 15H7" /></>;
const akarSchedule = <><path d="M9 20H6a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v3" /><path d="M8 2v2" /><path d="M15 2v2" /><path d="M2 8h19" /><path d="M18.5 15.643l-1.5 1.5" /><circle cx="17" cy="17" r="5" /></>;
const akarSearch = <><path d="M21 21l-4.486-4.494M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z" /></>;
const akarSend = <><path d="M9.912 12H4L2.023 4.135A.662.662 0 0 1 2 3.995c-.022-.721.772-1.221 1.46-.891L22 12 3.46 20.896c-.68.327-1.464-.159-1.46-.867a.66.66 0 0 1 .033-.186L3.5 15" /></>;
const akarShield = <><path d="M13.147 21.197l1.67-1.168a13.393 13.393 0 0 0 5.447-13.624.837.837 0 0 0-.453-.586L12 2 4.19 5.819a.837.837 0 0 0-.454.586 13.393 13.393 0 0 0 5.448 13.624l1.67 1.168a2 2 0 0 0 2.293 0z" /></>;
const akarShippingBoxV1 = <><path d="M11.029 2.54a2 2 0 0 1 1.942 0l7.515 4.174a1 1 0 0 1 .514.874v8.235a2 2 0 0 1-1.029 1.748l-7 3.89a2 2 0 0 1-1.942 0l-7-3.89A2 2 0 0 1 3 15.824V7.588a1 1 0 0 1 .514-.874L11.03 2.54z" /><path d="M3 7l9 5m0 0l9-5m-9 5v9.5" /><path d="M7.5 9.5l9-5" /><path d="M6 12.328L9 14" /></>;
const akarShoppingBag = <><path d="M3.977 9.84A2 2 0 0 1 5.971 8h12.058a2 2 0 0 1 1.994 1.84l.803 10A2 2 0 0 1 18.833 22H5.167a2 2 0 0 1-1.993-2.16l.803-10z" /><path d="M16 11V6a4 4 0 0 0-4-4v0a4 4 0 0 0-4 4v5" /></>;
const akarSignOut = <><path d="M13 12h9m0 0l-3.333-4M22 12l-3.333 4" /><path d="M14 7V5.174a2 2 0 0 0-2.166-1.993l-8 .666A2 2 0 0 0 2 5.84v12.32a2 2 0 0 0 1.834 1.993l8 .667A2 2 0 0 0 14 18.826V17" /></>;
const akarSparkles = <><path d="M5 2l.19.94a4 4 0 0 0 2.57 2.974L8 6l-.24.086A4 4 0 0 0 5.19 9.06L5 10l-.19-.94a4 4 0 0 0-2.57-2.974L2 6l.24-.086A4 4 0 0 0 4.81 2.94L5 2z" /><path d="M8 16l.23 1.276a2 2 0 0 0 1.219 1.501L10 19l-.551.223a2 2 0 0 0-1.22 1.5L8 22l-.23-1.276a2 2 0 0 0-1.219-1.501L6 19l.551-.223a2 2 0 0 0 1.22-1.5L8 16z" /><path d="M16 3l.556 2.654a8 8 0 0 0 5.213 5.92L23 12l-1.231.426a8 8 0 0 0-5.213 5.92L16 21l-.556-2.654a8 8 0 0 0-5.213-5.92L9 12l1.231-.426a8 8 0 0 0 5.213-5.92L16 3z" /></>;
const akarStar = <><path d="M11.074 2.633c.32-.844 1.531-.844 1.852 0l2.07 5.734c.145.38.514.633.926.633h5.087c.94 0 1.35 1.17.611 1.743L18 14a.968.968 0 0 0-.322 1.092L19 20.695c.322.9-.72 1.673-1.508 1.119l-4.917-3.12a1 1 0 0 0-1.15 0l-4.917 3.12c-.787.554-1.83-.22-1.508-1.119l1.322-5.603A.968.968 0 0 0 6 14l-3.62-3.257C1.64 10.17 2.052 9 2.99 9h5.087a.989.989 0 0 0 .926-.633l2.07-5.734z" /></>;
const akarStatisticDown = <><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 9l4 4 4-4 6 6" /><path d="M18 15h3v-3" /></>;
const akarStatisticUp = <><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 14l4-4 4 4 6-6" /><path d="M18 8h3v3" /></>;
const akarStop = <><path d="M8 2L2 8.156V16l6 6h8l6-6V8.156L16 2H8z" /><path d="M16 12H8" /></>;
const akarTag = <><path d="M15.244 21.366a2.164 2.164 0 0 1-3.061 0l-8.549-8.549A2.164 2.164 0 0 1 3 11.287V5.163C3 3.97 3.97 3 5.164 3h6.123c.573 0 1.124.228 1.53.634l8.549 8.549a2.164 2.164 0 0 1 0 3.061l-6.122 6.122z" /><path d="M6.5 6.5L7 7" /></>;
const akarThunder = <><path d="M17.684 3.603c.521-.659.03-1.603-.836-1.603h-6.716c-.375 0-.722.192-.909.502l-5.082 8.456c-.401.666.103 1.497.908 1.497h3.429l-3.23 8.065c-.467 1.02.795 1.953 1.643 1.215L20 9.331h-6.849l4.533-5.728z" /></>;
const akarToggleOn = <><rect x="2" y="7" width="20" height="10" rx="5" /><circle cx="17" cy="12" r="5" /></>;
const akarTrashCan = <><path d="M4 6h16l-1.58 14.22A2 2 0 0 1 16.432 22H7.568a2 2 0 0 1-1.988-1.78L4 6z" /><path d="M7.345 3.147A2 2 0 0 1 9.154 2h5.692a2 2 0 0 1 1.81 1.147L18 6H6l1.345-2.853z" /><path d="M2 6h20" /><path d="M10 11v5" /><path d="M14 11v5" /></>;
const akarTriangleAlert = <><path d="M12 9v5" /><path d="M12 17.5v.5" /><path d="M2.232 19.016L10.35 3.052c.713-1.403 2.59-1.403 3.302 0l8.117 15.964C22.45 20.36 21.544 22 20.116 22H3.883c-1.427 0-2.334-1.64-1.65-2.984z" /></>;
const akarWallet = <><path d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6z" /><path d="M2 8h20" /><path d="M2 12h7c0 1 .6 3 3 3s3-2 3-3h7" /></>;

/* ───────────── Usos ───────────── */

export const Activity = icono(akarThunder);
export const AlertTriangle = icono(akarTriangleAlert);
export const ArrowLeft = icono(akarArrowLeft);
export const ArrowRight = icono(akarArrowRight);
export const ArrowUpRight = icono(akarArrowUpRight);
export const Bank = icono(akarBank);
export const Banknote = icono(akarMoney);
export const BellRinging = icono(akarBell);
export const BookOpen = icono(akarBookOpen);
export const Bot = icono(akarComputing);
export const Building2 = icono(akarHomeAlt1);
export const Buildings = icono(akarHomeAlt1);
export const CalendarCheck = icono(akarCalendar);
export const CalendarCheck2 = icono(akarCircleCheck);
export const CalendarClock = icono(akarSchedule);
export const CalendarDays = icono(akarCalendar);
export const CalendarOff = icono(akarBlock);
export const CalendarPlus = icono(akarCalendar);
export const CalendarX2 = icono(akarCircleX);
export const Camera = icono(akarCamera);
export const CaretDown = icono(akarChevronDown);
export const ChartBar = icono(akarStatisticUp);
export const ChatsCircle = icono(akarChatDots);
export const Check = icono(akarCheck);
export const CheckCircle2 = icono(akarCircleCheck);
export const ChevronDown = icono(akarChevronDown);
export const ChevronLeft = icono(akarChevronLeft);
export const ChevronRight = icono(akarChevronRight);
export const ClipboardCheck = icono(akarCheckBox);
export const ClipboardList = icono(akarClipboard);
export const ClipboardText = icono(akarClipboard);
export const Clock = icono(akarClock);
export const Coins = icono(akarCoin);
export const CreditCard = icono(akarCreditCard);
export const Diamond = icono(akarGift);
export const Door = icono(akarDoor);
export const DoorClosed = icono(akarDoor);
export const DoorOpen = icono(akarCheckIn);
export const Download = icono(akarDownload);
export const Eraser = icono(akarBackspace);
export const ExternalLink = icono(akarLinkOut);
export const Eye = icono(akarEyeOpen);
export const EyeOff = icono(akarEyeSlashed);
export const FileJson = icono(akarFile);
export const FileSignature = icono(akarEdit);
export const FileText = icono(akarPaper);
export const Gauge = icono(akarDashboard);
export const Handshake = icono(akarTag);
export const History = icono(akarHistory);
export const HourglassMedium = icono(akarClock);
export const ImagePlus = icono(akarImage);
export const Key = icono(akarKey);
export const KeyRound = icono(akarKey);
export const Landmark = icono(akarBank);
export const ListChecks = icono(akarCheckBox);
export const LoaderCircle = icono(akarArrowCycle);
export const Lock = icono(akarLockOn);
export const LockOpen = icono(akarLockOff);
export const LogOut = icono(akarSignOut);
export const Mail = icono(akarEnvelope);
// Dibujo propio en la misma cuadrícula: Akar no trae salvavidas.
export const LifeBuoy = icono(<><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" /><path d="M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" /></>);
export const MapPin = icono(akarLocation);
export const MessageCircle = icono(akarChatBubble);
export const Mic = icono(akarMicrophone);
export const Minus = icono(akarMinus);
export const NotebookPen = icono(akarDraft);
export const Package = icono(akarShippingBoxV1);
export const PartyPopper = icono(akarFlag);
export const Pencil = icono(akarPencil);
export const PenNib = icono(akarEdit);
export const Percent = icono(akarPercentage);
export const Phone = icono(akarPhone);
export const Plane = icono(akarPlane);
export const Play = icono(akarPlay);
export const Plus = icono(akarPlus);
export const Power = icono(akarToggleOn);
export const Printer = icono(akarPaper);
export const Receipt = icono(akarReceipt);
export const RefreshCw = icono(akarArrowRepeat);
export const RotateCcw = icono(akarArrowCounterClockwise);
export const Scroll = icono(akarShield);
/** Compuesto con trazos de Akar: rostro dentro de un visor. */
export const ScanFace = icono(<><path d="M3 8V5a2 2 0 0 1 2-2h3" /><path d="M16 3h3a2 2 0 0 1 2 2v3" /><path d="M21 16v3a2 2 0 0 1-2 2h-3" /><path d="M8 21H5a2 2 0 0 1-2-2v-3" /><path d="M9 9.5v-.1" /><path d="M15 9.5v-.1" /><path d="M15.5 14c-.6 1.3-1.8 2-3.5 2s-2.9-.7-3.5-2" /></>);
export const Search = icono(akarSearch);
export const Send = icono(akarSend);
export const Settings = icono(akarGear);
export const ShieldAlert = icono(akarTriangleAlert);
export const ShieldCheck = icono(akarShield);
export const ShoppingBag = icono(akarShoppingBag);
export const Smiley = icono(akarFaceHappy);
export const Sparkles = icono(akarSparkles);
export const Square = icono(akarStop);
export const SquaresFour = icono(akarGrid);
export const Star = icono(akarStar);
export const Stethoscope = icono(akarHealth);
export const Trash2 = icono(akarTrashCan);
export const TrendingDown = icono(akarStatisticDown);
export const Upload = icono(akarCloudUpload);
export const UserFocus = icono(akarPerson);
export const UserPlus = icono(akarPersonAdd);
export const UserRound = icono(akarPerson);
export const UserX = icono(akarPersonCross);
export const Users = icono(akarPeopleMultiple);
export const Wallet = icono(akarWallet);
export const Warehouse = icono(akarHomeAlt1);
export const X = icono(akarCross);
