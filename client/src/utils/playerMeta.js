const COUNTRY_FLAGS = {
  India: '🇮🇳',
  Australia: '🇦🇺',
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'South Africa': '🇿🇦',
  'New Zealand': '🇳🇿',
  Pakistan: '🇵🇰',
  'Sri Lanka': '🇱🇰',
  'West Indies': '🌴',
  Bangladesh: '🇧🇩',
  Afghanistan: '🇦🇫',
  Zimbabwe: '🇿🇼',
  Ireland: '🇮🇪',
  Namibia: '🇳🇦',
  Nepal: '🇳🇵',
  Netherlands: '🇳🇱',
  Canada: '🇨🇦',
  USA: '🇺🇸',
  UAE: '🇦🇪',
  Italy: '🇮🇹',
  Seychelles: '🇸🇨',
  Unknown: '🌐',
};

const COUNTRY_CODES = {
  India: 'IND',
  Australia: 'AUS',
  England: 'ENG',
  'South Africa': 'RSA',
  'New Zealand': 'NZ',
  Pakistan: 'PAK',
  'Sri Lanka': 'SL',
  'West Indies': 'WI',
  Bangladesh: 'BAN',
  Afghanistan: 'AFG',
  Zimbabwe: 'ZIM',
  Ireland: 'IRE',
  Namibia: 'NAM',
  Nepal: 'NEP',
  Netherlands: 'NED',
  Canada: 'CAN',
  USA: 'USA',
  UAE: 'UAE',
  Italy: 'ITA',
  Seychelles: 'SEY',
  Unknown: 'INT',
};

export function getCountryFlag(country) {
  return COUNTRY_FLAGS[country] || '🏏';
}

export function getCountryCode(country) {
  return COUNTRY_CODES[country] || (country ? country.slice(0, 3).toUpperCase() : 'INT');
}

export function isLegendPlayer(player) {
  if (!player) return false;
  if (typeof player === 'object') {
    if (player.is_legend !== undefined && player.is_legend !== null) return Boolean(player.is_legend);
    return player.calculated_rating !== null && Number(player.calculated_rating) >= 80;
  }
  return Number(player) >= 80;
}

export function isLegendRating(ratingOrPlayer) {
  return isLegendPlayer(ratingOrPlayer);
}

export function getRoleMeta(role) {
  switch (role) {
    case 'Batter':
      return {
        short: 'BAT',
        badgeClass: 'bg-[#DCFCE7] text-[#166534] border-[#111827]',
        accentHex: '#166534',
      };
    case 'Wicketkeeper':
      return {
        short: 'WK',
        badgeClass: 'bg-[#FEF08A] text-[#111827] border-[#111827]',
        accentHex: '#D97706',
      };
    case 'All-Rounder':
      return {
        short: 'AR',
        badgeClass: 'bg-[#FEE2E2] text-[#991B1B] border-[#111827]',
        accentHex: '#B91C1C',
      };
    case 'Fast Bowler':
    case 'Spin Bowler':
    case 'Bowler':
      return {
        short: role === 'Spin Bowler' ? 'SPIN' : 'PACE',
        badgeClass: 'bg-[#E0F2FE] text-[#075985] border-[#111827]',
        accentHex: '#0369A1',
      };
    default:
      return {
        short: 'CRK',
        badgeClass: 'bg-white text-[#111827] border-[#111827]',
        accentHex: '#374151',
      };
  }
}
