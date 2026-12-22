const UpdateAnnouncementScreen = () => (
  <main className="fixed inset-0 isolate flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#06122d] px-4 text-white">
    <div
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(37,99,235,0.2),transparent_58%),linear-gradient(135deg,#06122d_0%,#081b3d_55%,#06122d_100%)]"
      aria-hidden="true"
    />
    <svg
      className="pointer-events-none absolute left-1/2 top-1/2 h-[min(78vw,76vh)] w-[min(110vw,1100px)] -translate-x-1/2 -translate-y-[58%] opacity-60 sm:opacity-75"
      viewBox="0 0 1200 500"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <mask id="update-date-mask">
          <rect width="1200" height="500" fill="black" />
          <text
            x="600"
            y="390"
            fill="white"
            textAnchor="middle"
            fontFamily="Inter, sans-serif"
            fontSize="390"
            fontWeight="800"
            letterSpacing="-18"
          >
            26.12
          </text>
        </mask>
        <pattern id="study-notes" width="190" height="120" patternUnits="userSpaceOnUse">
          <rect width="190" height="120" fill="#10336d" />
          <path d="M14 12h70M14 20h52M14 28h63M14 36h39" stroke="#65b8ff" strokeOpacity=".7" strokeWidth="2" />
          <path d="M106 10v48m0-48 5 7m-5-7-5 7M95 49l12-12 9 6 12-22 10 8 13-16" fill="none" stroke="#5de0dc" strokeOpacity=".8" strokeWidth="2" />
          <path d="M92 59h58M92 65h42M20 82h150M20 90h134M20 98h144" stroke="#a8cbff" strokeOpacity=".48" strokeWidth="1.5" />
          <text x="18" y="53" fill="#a8cbff" fillOpacity=".72" fontFamily="serif" fontSize="11">∑ y = α + βx</text>
          <text x="20" y="114" fill="#a8cbff" fillOpacity=".65" fontFamily="serif" fontSize="10">ΔY / ΔX · MC = MR</text>
        </pattern>
      </defs>
      <rect width="1200" height="500" fill="url(#study-notes)" mask="url(#update-date-mask)" />
      <g mask="url(#update-date-mask)" fill="none" stroke="#77c9ff" strokeOpacity=".45">
        <path d="M35 410C220 365 285 450 450 380S720 355 890 405 1080 425 1180 370" strokeWidth="3" />
        <path d="M40 430C225 385 300 465 465 398S735 374 900 423 1090 445 1170 393" strokeWidth="1.5" />
      </g>
    </svg>
    <div className="relative z-10 flex w-full max-w-6xl flex-col items-center text-center">
      <h1 className="bg-gradient-to-b from-white/90 via-[#dcebff]/88 to-[#83b8ff]/85 bg-clip-text text-[clamp(6rem,28vw,26rem)] font-extrabold leading-[0.82] tracking-[-0.09em] text-transparent drop-shadow-[0_8px_36px_rgba(45,128,255,0.24)]">
        26.12
      </h1>
      <p className="mt-8 space-y-1 text-[clamp(0.65rem,2vw,0.95rem)] font-semibold leading-relaxed tracking-[0.16em] text-[#dceaff] sm:mt-10 sm:tracking-[0.24em]">
        <span className="block">ECONNOTES’TA BÜYÜK GÜNCELLEME</span>
        <span className="block text-[#71c9ff]">ÇOK YAKINDA</span>
      </p>
    </div>
  </main>
);

export default UpdateAnnouncementScreen;
