// Ícones das habilidades e das funções dos agentes (traço de 24×24, desenhados
// com SvgPicture.string em AbilityIcon).
// Gerado a partir dos ícones da antiga seleção em HTML.
const Map<String, String> abilityIconPaths = {
  'assassino': '<path d="M12 2l3 9-3 3-3-3z"/><path d="M8 15h8M12 15v7"/>',
  'suporte': '<path d="M12 2l10 10-10 10L2 12z"/><path d="M12 8v8M8 12h8"/>',
  'especialista': '<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/><path d="M4 20h16"/>',
  'operador': '<rect x="3" y="3" width="18" height="18"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  'bolt': '<path d="M13 2L4 14h7l-2 8 10-12h-7l1-8z"/>',
  'flash': '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  'arc': '<path d="M3 19c3-12 13-12 17-4"/><path d="M20 10v5h-5"/><rect x="9" y="17" width="6" height="4"/>',
  'ult': '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M13 6l-5 7h4l-1 5 5-7h-4l1-5z"/>',
  'pulse': '<path d="M4 12a8 8 0 0 1 8-8M7 12a5 5 0 0 1 5-5M12 12l9 9"/><circle cx="12" cy="12" r="1.5"/>',
  'heal':
      '<rect x="4" y="15" width="16" height="5"/><path d="M12 3v9M7.5 7.5h9"/>',
  'dose': '<path d="M14 3l7 7M17.5 6.5L8 16l-3 1 1-3 9.5-9.5M5 19l-2 2"/>',
  'revive': '<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8 11l4-4 4 4"/>',
  'smoke': '<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/>',
  'front': '<path d="M2 12h20M17 7l5 5-5 5"/><path d="M10 4v16"/>',
  'pit': '<ellipse cx="12" cy="15" rx="9" ry="5"/><path d="M12 15c0-2 3-2 3 0s-4 3-5 0 3-4 6-1"/>',
  'cannon': '<path d="M4 21l5-8 5 8M9 13v-2"/><rect x="5" y="6" width="10" height="6"/><path d="M15 8l6-3v7l-6-1"/>',
  'wall2': '<rect x="3" y="6" width="18" height="12"/><path d="M3 12h18M9 6v6M15 12v6"/>',
  'mine': '<circle cx="12" cy="15" r="6"/><circle cx="12" cy="15" r="2"/><path d="M12 9V4M8 10L5 7M16 10l3-3"/>',
  'tide': '<path d="M2 14c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/><path d="M2 19c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/><path d="M12 3v6M9 6l3 3 3-3"/>',
  'drop': '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M4 4l2 2M20 4l-2 2"/>',
  'dive': '<path d="M12 3v10M8 9l4 4 4-4"/><path d="M2 18c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/>',
  'clone': '<circle cx="8" cy="7" r="3"/><path d="M3 20v-3a5 5 0 0 1 10 0v3"/><circle cx="16" cy="7" r="3" stroke-dasharray="2 2"/><path d="M14 13a5 5 0 0 1 7 4v3" stroke-dasharray="2 2"/>',
  'storm': '<path d="M6 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z"/><path d="M12 15l-2 4h4l-2 4"/>',
  'seal': '<rect x="5" y="10" width="14" height="11"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  'dragonfly': '<path d="M12 4v17"/><circle cx="12" cy="5" r="2"/><path d="M12 8C8 5 3 6 3 8s5 2 9 1M12 8c4-3 9-2 9 0s-5 2-9 1M12 12c-3-1-7 0-7 2s4 1 7 0M12 12c3-1 7 0 7 2s-4 1-7 0"/>',
  'inhibitor': '<g transform="rotate(-24 12 12) translate(.4 2.2)"><circle cx="17" cy="8.4" r="2.8"/><path d="M19.7 7.4l3 1.1-3 1.1"/><path d="M14.4 7.1C11.6 7.6 8.8 9.2 7 11.4M15.9 10.6C13.6 13.1 10.2 14.3 7 14"/><path d="M7 11.4l-2.4-.4v3.4L7 14"/><path d="M2.6 11.2l-1.8-.6M2.6 12.7H.6M2.6 14.2l-1.8.6"/><path d="M10.8 10.2L10 3.6l4.4 4.3"/></g>',
  'bear': '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M4 13a8 7 0 0 1 16 0 8 8 0 0 1-16 0z"/><path d="M9 12h1M14 12h1M10 16h4"/>',
  'bigbear': '<path d="M12 2c3 4 7 5 7 11a7 7 0 0 1-14 0c0-6 4-7 7-11z"/><circle cx="9" cy="10" r="1.5"/><circle cx="15" cy="10" r="1.5"/><path d="M8 15a4 3 0 0 0 8 0"/>',
};
