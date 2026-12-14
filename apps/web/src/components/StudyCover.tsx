// Local vector covers stay available offline and do not compete with the study text.
const palettes = [
  ['#edb379', '#ffdfa4', '#ba694c', '#8d4240', '#542735'],
  ['#79afb4', '#ffe5ac', '#559195', '#2c626c', '#153b4a'],
  ['#929cc7', '#ffe2bb', '#686f9a', '#424d77', '#242f50'],
  ['#d2b678', '#fff0be', '#96a16c', '#5c754d', '#2b4e45'],
];

export function StudyCover({ id }: { id: string }) {
  const index = id === 'meet-jesus' ? 1 : Array.from(id).reduce((n, c) => n * 31 + c.charCodeAt(0), 0) & 3;
  const [sky, light, far, mid, close] = palettes[index];
  return <svg className="study-cover" aria-hidden="true" viewBox="0 0 84 112">
    <rect width="84" height="112" fill={sky} />
    {[16, 22, 28, 34].map(r => <circle key={r} cx="54" cy="32" r={r} fill="none" stroke={light} opacity=".42" />)}
    <circle cx="54" cy="32" r="13" fill={light} />
    <path d="M0 50 18 29 29 43 37 37 61 58 84 32V112H0Z" fill={far} />
    <path d="M0 54Q30 42 54 65L84 48V112H0Z" fill={mid} />
    <path d="M0 69Q46 64 84 72V112H0Z" fill={close} />
    <path d="M10 18q4-2 7 2 2-4 7-4M24 26q3-1 5 2 1-3 5-3" stroke={close} fill="none" strokeWidth="1.3" />
    {index === 1 ? <>
      <path d="M0 67H84V112H0Z" fill={far} />
      <path d="M0 73h36m19 0h29M0 80h17m8 0h40m12 0h7M5 92h51m6 0h26M15 102h64" stroke={light} opacity=".5" />
      <path d="M26 69q20 4 36-1l-7 8H33ZM44 44h1v27h-1Z" fill={close} />
      <path d="M42 45 28 66l14-1ZM47 50l11 15H47Z" fill={light} />
      <path d="M0 84Q17 85 39 109L84 99V112H0Z" fill={close} />
    </> : <>
      <path d="M51 66Q5 81 48 88T26 112H59Q86 86 50 84T51 66" fill={light} opacity=".8" />
      {[12, 21, 73].map((x, i) => <path key={x} transform={`translate(${x} ${66 + i * 6})`} d="M-1 8v-9h-6l4-9h-2l5-17 5 17H3l4 9H1v9Z" fill={close} />)}
      <path d="M0 85q11 2 25 14M0 93l18 10m66-24-15 5" fill="none" stroke={mid} strokeWidth="1.6" />
    </>}
  </svg>;
}
