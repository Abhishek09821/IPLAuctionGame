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

export function isLegendRating(rating) {
  return rating !== null && rating !== undefined && Number(rating) >= 75;
}

export function getRoleMeta(role) {
  switch (role) {
    case 'Batter':
      return {
        short: 'BAT',
        badgeClass: 'bg-[#B8F36B]/15 text-[#B8F36B] border-[#B8F36B]/35',
        accentHex: '#B8F36B',
      };
    case 'Wicketkeeper':
      return {
        short: 'WK',
        badgeClass: 'bg-[#E6BD70]/15 text-[#E6BD70] border-[#E6BD70]/40',
        accentHex: '#E6BD70',
      };
    case 'All-Rounder':
      return {
        short: 'AR',
        badgeClass: 'bg-[#4DD6C8]/15 text-[#4DD6C8] border-[#4DD6C8]/40',
        accentHex: '#4DD6C8',
      };
    case 'Fast Bowler':
    case 'Spin Bowler':
    case 'Bowler':
      return {
        short: role === 'Spin Bowler' ? 'SPIN' : 'PACE',
        badgeClass: 'bg-sky-400/15 text-sky-300 border-sky-400/35',
        accentHex: '#38BDF8',
      };
    default:
      return {
        short: 'CRK',
        badgeClass: 'bg-[#1B2A3D] text-[#91A0B3] border-white/15',
        accentHex: '#91A0B3',
      };
  }
}

