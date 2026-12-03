/**
 * Bespoke physical souvenir product mockups styled in the Bubu & Dudu palette.
 * Dynamically recolors based on the selected variant's colorHex.
 */

function MiniBubuDuduFace({ x = 100, y = 100, scale = 1 }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Dudu (brown bear) slightly behind right */}
      <circle cx="14" cy="-12" r="5" fill="#B58463" stroke="#4A3022" strokeWidth="2" />
      <circle cx="32" cy="-12" r="5" fill="#B58463" stroke="#4A3022" strokeWidth="2" />
      <ellipse cx="23" cy="2" rx="15" ry="13" fill="#B58463" stroke="#4A3022" strokeWidth="2" />
      <circle cx="18" cy="1" r="1.7" fill="#4A3022" />
      <circle cx="28" cy="1" r="1.7" fill="#4A3022" />
      <circle cx="30" cy="5" r="3" fill="#F4A261" opacity="0.7" />
      <path d="M21 4 Q23 7 25 4" fill="none" stroke="#4A3022" strokeWidth="1.6" strokeLinecap="round" />

      {/* Bubu (white panda) front left */}
      <circle cx="-18" cy="-14" r="5.2" fill="#4A3022" />
      <circle cx="2" cy="-14" r="5.2" fill="#4A3022" />
      <ellipse cx="-8" cy="-1" rx="16" ry="14" fill="#FFFFFF" stroke="#4A3022" strokeWidth="2" />
      <circle cx="-14" cy="-1" r="1.8" fill="#4A3022" />
      <circle cx="-2" cy="-1" r="1.8" fill="#4A3022" />
      <circle cx="-17" cy="3" r="3.2" fill="#FF9EB5" opacity="0.85" />
      <circle cx="1" cy="3" r="3.2" fill="#FF9EB5" opacity="0.85" />
      <path d="M-11 2 Q-8 5 -5 2" fill="none" stroke="#4A3022" strokeWidth="1.6" strokeLinecap="round" />

      {/* Little heart */}
      <path
        d="M8 -16 C8 -19, 12 -19, 12 -16 C12 -19, 16 -19, 16 -16 C16 -13, 12 -10, 12 -10 C12 -10, 8 -13, 8 -16 Z"
        fill="#FF6B8B"
      />
    </g>
  );
}

export default function ProductMockup({ type, colorHex = "#FAF6F0", size = 180 }) {
  const stroke = "#4A3022";

  switch (type) {
    case "pillow":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          {/* Soft shadow */}
          <ellipse cx="100" cy="172" rx="64" ry="10" fill="rgba(74,48,34,0.12)" />
          {/* Plush pillow body */}
          <path
            d="M36 52 Q100 38 164 52 Q176 100 164 148 Q100 162 36 148 Q24 100 36 52 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Inner stitched seam */}
          <path
            d="M44 60 Q100 48 156 60 Q166 100 156 140 Q100 152 44 140 Q34 100 44 60 Z"
            fill="none"
            stroke="rgba(74,48,34,0.22)"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
          <MiniBubuDuduFace x={94} y={102} scale={1.25} />
        </svg>
      );

    case "mug":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="95" cy="170" rx="52" ry="9" fill="rgba(74,48,34,0.12)" />
          {/* Steam */}
          <path d="M76 42 Q70 30 78 20" fill="none" stroke="#FF9EB5" strokeWidth="3" strokeLinecap="round" />
          <path d="M98 38 Q92 26 100 16" fill="none" stroke="#7EC8E3" strokeWidth="3" strokeLinecap="round" />
          {/* Mug handle */}
          <path
            d="M138 74 C168 74, 168 128, 138 128"
            fill="none"
            stroke={stroke}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M138 74 C168 74, 168 128, 138 128"
            fill="none"
            stroke={colorHex}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Mug body */}
          <path
            d="M50 58 L140 58 L136 148 C135 158, 124 164, 95 164 C66 164, 55 158, 54 148 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Rim */}
          <ellipse cx="95" cy="58" rx="45" ry="9" fill="#FFFDF9" stroke={stroke} strokeWidth="3" />
          <ellipse cx="95" cy="59" rx="37" ry="5.5" fill="#8D5B4C" />
          <MiniBubuDuduFace x={89} y={114} scale={1.08} />
        </svg>
      );

    case "tote":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="55" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Tote straps */}
          <path d="M72 64 C72 24, 128 24, 128 64" fill="none" stroke={stroke} strokeWidth="7" strokeLinecap="round" />
          <path d="M72 64 C72 24, 128 24, 128 64" fill="none" stroke={colorHex} strokeWidth="3.5" strokeLinecap="round" />
          {/* Bag body */}
          <path
            d="M46 64 L154 64 L160 162 C160 168, 154 170, 148 170 L52 170 C46 170, 40 168, 40 162 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Paper plane accent */}
          <path d="M62 146 L138 134 L88 152 Z" fill="#5EB8E5" stroke={stroke} strokeWidth="2" />
          <MiniBubuDuduFace x={94} y={108} scale={1.15} />
        </svg>
      );

    case "hoodie":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="58" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Sleeves & torso */}
          <path
            d="M66 44 L30 74 L44 128 L60 124 L60 166 L140 166 L140 124 L156 128 L170 74 L134 44 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Hood */}
          <path
            d="M72 44 C72 22, 128 22, 128 44 C120 56, 80 56, 72 44 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
          />
          {/* Drawstrings */}
          <line x1="90" y1="54" x2="90" y2="76" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="110" y1="54" x2="110" y2="76" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          {/* Kangaroo pocket */}
          <path d="M72 132 L128 132 L134 156 L66 156 Z" fill="rgba(255,255,255,0.28)" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <MiniBubuDuduFace x={95} y={100} scale={0.92} />
        </svg>
      );

    case "pin":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          {/* Backing card */}
          <rect x="44" y="26" width="112" height="148" rx="14" fill="#FFFDF9" stroke={stroke} strokeWidth="3" />
          <circle cx="100" cy="40" r="5" fill="#F1E3D8" stroke={stroke} strokeWidth="2" />
          <text x="100" y="156" textAnchor="middle" fontSize="11" fontWeight="800" fill={stroke} fontFamily="Fredoka, sans-serif">
            BUBU &amp; DUDU
          </text>
          {/* Enamel pin badge */}
          <circle cx="100" cy="96" r="42" fill={colorHex} stroke={stroke} strokeWidth="4" />
          <circle cx="100" cy="96" r="35" fill="#FFF6EE" stroke="#FFFFFF" strokeWidth="2" />
          <MiniBubuDuduFace x={94} y={98} scale={1.1} />
        </svg>
      );

    case "keychain":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          {/* Keyring */}
          <circle cx="100" cy="36" r="16" fill="none" stroke={colorHex} strokeWidth="6" />
          <circle cx="100" cy="36" r="16" fill="none" stroke={stroke} strokeWidth="2" />
          {/* Link */}
          <rect x="96" y="50" width="8" height="16" rx="4" fill={colorHex} stroke={stroke} strokeWidth="2" />
          {/* Acrylic charm */}
          <rect x="52" y="66" width="96" height="96" rx="28" fill="#E3F4FC" stroke={stroke} strokeWidth="3.5" />
          <rect x="58" y="72" width="84" height="84" rx="22" fill="#FFFFFF" opacity="0.7" />
          <MiniBubuDuduFace x={94} y={114} scale={1.18} />
        </svg>
      );

    case "sticker":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          {/* Sticker sheet */}
          <rect x="34" y="28" width="132" height="146" rx="16" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <rect x="44" y="38" width="112" height="126" rx="10" fill={colorHex} opacity="0.35" />
          {/* Die-cut sticker 1 */}
          <circle cx="76" cy="78" r="24" fill="#FFFFFF" stroke={stroke} strokeWidth="2.5" />
          <MiniBubuDuduFace x={72} y={79} scale={0.62} />
          {/* Die-cut sticker 2 (heart) */}
          <path
            d="M124 68 C124 58, 138 58, 138 68 C138 58, 152 58, 152 68 C152 80, 138 92, 138 92 C138 92, 124 80, 124 68 Z"
            fill="#FF6B8B"
            stroke={stroke}
            strokeWidth="2.5"
          />
          {/* Die-cut sticker 3 (pill) */}
          <rect x="54" y="116" width="92" height="32" rx="16" fill="#FCE883" stroke={stroke} strokeWidth="2.5" />
          <text x="100" y="136" textAnchor="middle" fontSize="11" fontWeight="800" fill={stroke} fontFamily="Fredoka, sans-serif">
            HUG ME!
          </text>
        </svg>
      );

    case "deskmat":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="152" rx="80" ry="12" fill="rgba(74,48,34,0.12)" />
          {/* XL Desk Mat */}
          <rect x="18" y="54" width="164" height="92" rx="14" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          {/* Stitched border */}
          <rect
            x="25"
            y="61"
            width="150"
            height="78"
            rx="10"
            fill="none"
            stroke="rgba(74,48,34,0.28)"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
          <MiniBubuDuduFace x={94} y={102} scale={1.15} />
        </svg>
      );

    case "snowglobe":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="56" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Glass dome */}
          <circle cx="100" cy="90" r="56" fill="#E6F6FD" stroke={stroke} strokeWidth="3.5" />
          {/* Glass highlight */}
          <path d="M64 62 Q78 44 102 44" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          {/* Swirling stars */}
          <circle cx="68" cy="76" r="3" fill="#FFD166" />
          <circle cx="132" cy="70" r="3.5" fill="#FF6B8B" />
          <circle cx="126" cy="112" r="2.8" fill="#FFD166" />
          <circle cx="72" cy="116" r="2.5" fill="#FF9EB5" />
          <MiniBubuDuduFace x={94} y={96} scale={1.15} />
          {/* Resin pedestal base */}
          <path
            d="M56 138 L144 138 L152 164 C152 170, 144 172, 100 172 C56 172, 48 170, 48 164 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <rect x="70" y="148" width="60" height="14" rx="7" fill="#FFFDF9" stroke={stroke} strokeWidth="2" />
          <text x="100" y="158.5" textAnchor="middle" fontSize="8" fontWeight="800" fill={stroke} fontFamily="Fredoka, sans-serif">
            STARLIGHT PIER
          </text>
        </svg>
      );

    case "bottle":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="40" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Straw */}
          <path d="M108 18 L100 44" stroke="#FF6B8B" strokeWidth="6" strokeLinecap="round" />
          {/* Lid */}
          <rect x="72" y="42" width="56" height="16" rx="6" fill={stroke} />
          {/* Tumbler body */}
          <path
            d="M68 58 L132 58 L126 162 C125 168, 118 172, 100 172 C82 172, 75 168, 74 162 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <MiniBubuDuduFace x={94} y={114} scale={1.0} />
        </svg>
      );

    case "notebook":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="102" cy="174" rx="52" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Pages edge */}
          <rect x="52" y="34" width="102" height="134" rx="10" fill="#FFFDF9" stroke={stroke} strokeWidth="3" />
          {/* Hardcover */}
          <rect x="46" y="30" width="100" height="134" rx="10" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          {/* Spine */}
          <rect x="46" y="30" width="14" height="134" rx="6" fill="rgba(74,48,34,0.16)" />
          {/* Bookmark ribbon */}
          <path d="M120 164 L120 180 L126 174 L132 180 L132 164 Z" fill="#FF6B8B" stroke={stroke} strokeWidth="2" />
          <MiniBubuDuduFace x={96} y={96} scale={1.05} />
        </svg>
      );

    case "blanket":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="170" rx="68" ry="9" fill="rgba(74,48,34,0.12)" />
          {/* Folded throw blanket */}
          <rect x="34" y="54" width="132" height="106" rx="18" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          <path d="M34 86 Q100 96 166 86" fill="none" stroke={stroke} strokeWidth="3" />
          {/* Fluffy sherpa trim */}
          <rect x="34" y="138" width="132" height="22" rx="10" fill="#FFFDF9" stroke={stroke} strokeWidth="3" />
          <MiniBubuDuduFace x={94} y={114} scale={0.98} />
        </svg>
      );

    case "cap":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="156" rx="68" ry="10" fill="rgba(74,48,34,0.12)" />
          {/* Cap dome */}
          <path d="M44 114 C44 62, 156 62, 156 114 Z" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          {/* Top button */}
          <circle cx="100" cy="70" r="5" fill={stroke} />
          {/* Brim */}
          <path d="M42 114 Q100 132 174 122 Q162 142 100 142 Q44 138 42 114 Z" fill={colorHex} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <MiniBubuDuduFace x={94} y={98} scale={0.88} />
        </svg>
      );

    case "lamp":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          {/* Warm glow halo */}
          <circle cx="100" cy="96" r="66" fill="#FCE883" opacity="0.35" />
          <ellipse cx="100" cy="168" rx="48" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Lamp base */}
          <rect x="64" y="144" width="72" height="18" rx="9" fill="#C89F81" stroke={stroke} strokeWidth="3" />
          {/* Silicone dome */}
          <path d="M56 144 C56 76, 144 76, 144 144 Z" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          <MiniBubuDuduFace x={94} y={116} scale={1.0} />
        </svg>
      );

    case "passport":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="172" rx="50" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Passport cover */}
          <rect x="52" y="34" width="96" height="132" rx="12" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          <rect x="60" y="42" width="80" height="116" rx="8" fill="none" stroke="rgba(74,48,34,0.28)" strokeWidth="1.6" strokeDasharray="4 4" />
          <text x="100" y="66" textAnchor="middle" fontSize="10" fontWeight="800" fill={stroke} fontFamily="Fredoka, sans-serif">
            PASSPORT
          </text>
          <MiniBubuDuduFace x={94} y={108} scale={1.0} />
        </svg>
      );

    case "backpack":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="56" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Top loop handle */}
          <path d="M84 42 C84 22, 116 22, 116 42" fill="none" stroke={stroke} strokeWidth="6" strokeLinecap="round" />
          {/* Side pockets */}
          <rect x="42" y="106" width="16" height="44" rx="8" fill={colorHex} stroke={stroke} strokeWidth="3" />
          <rect x="142" y="106" width="16" height="44" rx="8" fill={colorHex} stroke={stroke} strokeWidth="3" />
          {/* Main body */}
          <rect x="52" y="42" width="96" height="124" rx="34" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          {/* Front zipper pocket */}
          <rect x="64" y="112" width="72" height="42" rx="14" fill="rgba(255,255,255,0.42)" stroke={stroke} strokeWidth="2.5" />
          <line x1="72" y1="122" x2="128" y2="122" stroke={stroke} strokeWidth="2" strokeDasharray="4 3" />
          {/* Heart zipper pull */}
          <circle cx="100" cy="126" r="4" fill="#FF5C77" stroke={stroke} strokeWidth="1.5" />
          <MiniBubuDuduFace x={94} y={84} scale={1.0} />
        </svg>
      );

    case "windbreaker":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="176" rx="58" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Sleeves & shell */}
          <path
            d="M66 44 L28 78 L42 130 L60 124 L60 166 L140 166 L140 124 L158 130 L172 78 L134 44 Z"
            fill={colorHex}
            stroke={stroke}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Colorblock chest panel */}
          <path d="M60 104 L140 104 L140 166 L60 166 Z" fill="#FFFDF9" opacity="0.72" />
          <path d="M60 104 L140 104" stroke={stroke} strokeWidth="2.5" />
          {/* Center zip */}
          <line x1="100" y1="48" x2="100" y2="166" stroke={stroke} strokeWidth="2.5" />
          {/* Collar */}
          <path d="M74 44 Q100 58 126 44 L120 32 L80 32 Z" fill={colorHex} stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <MiniBubuDuduFace x={94} y={80} scale={0.86} />
        </svg>
      );

    case "bell":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="172" rx="46" ry="8" fill="rgba(74,48,34,0.12)" />
          {/* Handlebar clamp */}
          <rect x="86" y="132" width="28" height="28" rx="6" fill="#D9E2EC" stroke={stroke} strokeWidth="3" />
          <circle cx="100" cy="146" r="6" fill="#FFFDF9" stroke={stroke} strokeWidth="2.5" />
          {/* Ringer lever */}
          <path d="M142 114 L164 108" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <circle cx="166" cy="107" r="7" fill="#FF5C77" stroke={stroke} strokeWidth="2.5" />
          {/* Bell dome */}
          <path d="M46 118 C46 58, 154 58, 154 118 Z" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          <rect x="42" y="118" width="116" height="14" rx="7" fill="#FFFDF9" stroke={stroke} strokeWidth="3" />
          <MiniBubuDuduFace x={94} y={96} scale={0.94} />
        </svg>
      );

    case "postcard":
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="168" rx="68" ry="9" fill="rgba(74,48,34,0.12)" />
          {/* Back postcard */}
          <rect x="44" y="42" width="118" height="84" rx="10" fill={colorHex} stroke={stroke} strokeWidth="3" transform="rotate(-6 100 84)" />
          {/* Front postcard */}
          <rect x="36" y="64" width="128" height="88" rx="10" fill="#FFFDF9" stroke={stroke} strokeWidth="3.5" />
          <rect x="44" y="72" width="66" height="72" rx="6" fill={colorHex} opacity="0.55" />
          {/* Stamp */}
          <rect x="134" y="74" width="20" height="24" rx="3" fill="#FF6B8B" stroke={stroke} strokeWidth="2" />
          {/* Address lines */}
          <line x1="120" y1="112" x2="154" y2="112" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="120" y1="124" x2="154" y2="124" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="120" y1="136" x2="144" y2="136" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <MiniBubuDuduFace x={73} y="108" scale={0.85} />
        </svg>
      );

    case "giftbox":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="100" cy="172" rx="64" ry="10" fill="rgba(74,48,34,0.14)" />
          {/* Box base */}
          <rect x="42" y="74" width="116" height="90" rx="12" fill="#FFFDF9" stroke={stroke} strokeWidth="3.5" />
          {/* Box lid */}
          <rect x="34" y="56" width="132" height="26" rx="9" fill={colorHex} stroke={stroke} strokeWidth="3.5" />
          {/* Vertical ribbon */}
          <rect x="90" y="56" width="20" height="108" fill="#FF6B8B" stroke={stroke} strokeWidth="2.5" />
          {/* Bow */}
          <path d="M100 56 C78 30, 62 46, 86 56 Z" fill="#FF6B8B" stroke={stroke} strokeWidth="2.5" />
          <path d="M100 56 C122 30, 138 46, 114 56 Z" fill="#FF6B8B" stroke={stroke} strokeWidth="2.5" />
          {/* Gift tag */}
          <circle cx="100" cy="122" r="26" fill="#FFF7CC" stroke={stroke} strokeWidth="2.5" />
          <MiniBubuDuduFace x={96} y={123} scale={0.72} />
        </svg>
      );
  }
}
