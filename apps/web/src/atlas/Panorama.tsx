// A repeating star field and an original cut-paper horizon, drawn entirely offline.
export default function Panorama() {
  return <svg className="atlas-sky" viewBox="0 0 840 160" preserveAspectRatio="xMaxYMax slice" focusable="false" aria-hidden="true">
    <defs>
      <radialGradient id="atlas-glow"><stop stopColor="#fbe2a2"/><stop offset="1" stopColor="#f49f60"/></radialGradient>
      <pattern id="atlas-hatch" width="6" height="6" patternUnits="userSpaceOnUse">
        <path d="M0 1h6" stroke="#fcc379" opacity=".4" />
      </pattern>
      <g id="atlas-palm" fill="#2b2326">
        <path d="M-3 52Q4 19 0 2Q8 23 2 52Z"/>
        <path d="M1 3Q-17 -3 -26 13Q-18 8 -11 8L-8 5L-7 7L0 5Q-16 10 -14 26Q-11 20 -8 18L-6 12L-5 15L2 5Q15 11 18 23Q19 7 4 3Q14 2 27 11Q20 -3 6 0Q17 -9 21 -7Q10 -12 2 -2Q-4 -16 -15 -13Q-3 -6 -2 0Q-18 -9 -24 0Q-13 -3 1 3"/>
      </g>
    </defs>
    {Array.from({length:44}, (_,i) => <circle key={i} cx={i * 109 % 838} cy={i * i * 19 % 89} r={i%4 ? .7 : 1.4} fill="#ffe1a8" opacity=".62"/>)}
    <g transform="translate(626 72)">
      <circle r="51" fill="url(#atlas-glow)" />
      {[56,69,85,106].map(r=><circle key={r} r={r} fill="none" stroke="#ffca87" strokeOpacity=".34"/>)}
      <circle r="62" fill="none" stroke="#ffca87" strokeWidth="4" strokeDasharray="1 5" opacity=".7"/>
    </g>
    <path fill="#ba6b49" d="M170 112L310 74L368 90L432 68L533 91L578 75L645 88L735 47L781 75L840 63V160H170Z"/>
    <path fill="#85433b" d="M202 101Q412 71 473 101L511 80L578 100L613 82L668 94L743 74L840 85V160H202Z"/>
    <path fill="#e49c5b" d="M343 116L422 41L503 116Z M436 110L496 64L545 110Z"/>
    <path fill="#663334" d="M422 41L503 116H442Z M496 64L545 110H502Z"/>
    <path fill="url(#atlas-hatch)" d="M343 116L422 41L503 116Z M463 93L496 64L545 110Z"/>
    <path fill="#4d2a30" d="M512 114V85H526V79H537V73H547V66H561V84H578V74H586V55Q591 40 596 55V88H606V80H613V70H649V77H672V57H686V87H736V75H840V140Z"/>
    <path fill="#562928" d="M603 70Q631 31 659 70Z M630 49V39H632V49ZM546 68Q551 55 562 68Z"/>
    {Array.from({length:18}, (_,i)=><path key={i} d={`M${530+i*10} ${i%3===0?93:88}v-6a2 2 0 0 1 4 0v6Z`} fill="#f4aa62" opacity={i%4===0?.35:.8}/>)}
    <path fill="#2b2326" d="M682 64L744 34L808 64Z M689 66H801V72H689Z M686 104H805V109H686Z M679 110H812V117H679Z"/>
    <path fill="#b8774d" d="M698 60L744 40L789 60Z"/>
    {Array.from({length:8}, (_,i)=><path key={i} fill="#312529" transform={`translate(${692+i*14},71)`} d="M0 0H9V4H8V29H9V34H0V29H1V4H0Z"/>)}
    <path fill="#2d2226" d="M0 100Q235 132 447 108T673 108Q751 118 840 96V160H0Z"/>
    <use href="#atlas-palm" transform="translate(516 63) scale(1.05)"/>
    <use href="#atlas-palm" transform="translate(499 83) scale(.7)"/>
    <use href="#atlas-palm" transform="translate(819 61) scale(1.26)"/>
    <path d="M676 22q6-3 11 2q3-7 10-6m-150 12q3-3 9 0q4-7 10-5" fill="none" stroke="#281f2a" strokeWidth="2"/>
  </svg>;
}
