/** Si la sesión caducó durante esta visita, para explicarlo en la pantalla de acceso. */
let expired = false;

export const sessionExpired = () => expired;
export const setSessionExpired = (value: boolean) => {
  expired = value;
};
