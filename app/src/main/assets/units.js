// Unit tables. Linear units carry a factor to the category's base unit;
// non-linear ones (temperature, fuel economy) carry to/from functions.
const UNIT_CATS = [
  { id: 'length', name: 'Length', ico: '📏', def: ['m', 'ft'], units: [
    ['nm', 'Nanometer', 1e-9], ['um', 'Micrometer', 1e-6, 'µm'], ['mm', 'Millimeter', 1e-3], ['cm', 'Centimeter', 1e-2],
    ['m', 'Meter', 1], ['km', 'Kilometer', 1e3], ['in', 'Inch', 0.0254], ['ft', 'Foot', 0.3048],
    ['yd', 'Yard', 0.9144], ['mi', 'Mile', 1609.344], ['nmi', 'Nautical mile', 1852], ['ly', 'Light-year', 9.4607304725808e15]] },
  { id: 'mass', name: 'Weight', ico: '⚖️', def: ['kg', 'lb'], units: [
    ['mg', 'Milligram', 1e-6], ['g', 'Gram', 1e-3], ['kg', 'Kilogram', 1], ['t', 'Metric ton', 1e3],
    ['oz', 'Ounce', 0.028349523125], ['lb', 'Pound', 0.45359237], ['st', 'Stone', 6.35029318],
    ['ust', 'US ton', 907.18474, 'ton'], ['ukt', 'Imperial ton', 1016.0469088, 'LT'], ['ct', 'Carat', 0.0002], ['tola', 'Tola', 0.0116638038]] },
  { id: 'temp', name: 'Temperature', ico: '🌡️', def: ['C', 'F'], units: [
    ['C', 'Celsius', [v => v, v => v], '°C'],
    ['F', 'Fahrenheit', [v => (v - 32) * 5 / 9, v => v * 9 / 5 + 32], '°F'],
    ['K', 'Kelvin', [v => v - 273.15, v => v + 273.15], 'K'],
    ['R', 'Rankine', [v => (v - 491.67) * 5 / 9, v => v * 9 / 5 + 491.67], '°R']] },
  { id: 'area', name: 'Area', ico: '⬛', def: ['m2', 'ft2'], units: [
    ['mm2', 'Square millimeter', 1e-6, 'mm²'], ['cm2', 'Square centimeter', 1e-4, 'cm²'], ['m2', 'Square meter', 1, 'm²'],
    ['ha', 'Hectare', 1e4], ['km2', 'Square kilometer', 1e6, 'km²'], ['in2', 'Square inch', 0.00064516, 'in²'],
    ['ft2', 'Square foot', 0.09290304, 'ft²'], ['yd2', 'Square yard', 0.83612736, 'yd²'], ['ac', 'Acre', 4046.8564224],
    ['mi2', 'Square mile', 2589988.110336, 'mi²']] },
  { id: 'volume', name: 'Volume', ico: '🧪', def: ['L', 'galus'], units: [
    ['mL', 'Milliliter', 1e-3], ['L', 'Liter', 1], ['m3', 'Cubic meter', 1e3, 'm³'], ['tsp', 'Teaspoon (US)', 0.00492892159375],
    ['tbsp', 'Tablespoon (US)', 0.01478676478125], ['floz', 'Fluid ounce (US)', 0.0295735295625, 'fl oz'],
    ['cup', 'Cup (US)', 0.2365882365], ['pt', 'Pint (US)', 0.473176473], ['qt', 'Quart (US)', 0.946352946],
    ['galus', 'Gallon (US)', 3.785411784, 'gal'], ['galuk', 'Gallon (UK)', 4.54609, 'gal UK'],
    ['in3', 'Cubic inch', 0.016387064, 'in³'], ['ft3', 'Cubic foot', 28.316846592, 'ft³']] },
  { id: 'speed', name: 'Speed', ico: '💨', def: ['kmh', 'mph'], units: [
    ['ms', 'Meters per second', 1, 'm/s'], ['kmh', 'Kilometers per hour', 1 / 3.6, 'km/h'], ['mph', 'Miles per hour', 0.44704, 'mph'],
    ['kn', 'Knot', 1852 / 3600, 'kn'], ['fts', 'Feet per second', 0.3048, 'ft/s'], ['mach', 'Mach', 340.29, 'Ma'],
    ['c', 'Speed of light', 299792458, 'c']] },
  { id: 'time', name: 'Time', ico: '⏱️', def: ['h', 'min'], units: [
    ['ns', 'Nanosecond', 1e-9], ['us', 'Microsecond', 1e-6, 'µs'], ['ms', 'Millisecond', 1e-3], ['s', 'Second', 1],
    ['min', 'Minute', 60], ['h', 'Hour', 3600], ['d', 'Day', 86400], ['wk', 'Week', 604800],
    ['mo', 'Month', 2629746], ['yr', 'Year', 31556952], ['dec', 'Decade', 315569520], ['cen', 'Century', 3155695200]] },
  { id: 'data', name: 'Data', ico: '💾', def: ['GB', 'MB'], units: [
    ['b', 'Bit', 1 / 8, 'bit'], ['B', 'Byte', 1], ['KB', 'Kilobyte', 1e3], ['MB', 'Megabyte', 1e6], ['GB', 'Gigabyte', 1e9],
    ['TB', 'Terabyte', 1e12], ['PB', 'Petabyte', 1e15], ['KiB', 'Kibibyte', 1024], ['MiB', 'Mebibyte', 1048576],
    ['GiB', 'Gibibyte', 1073741824], ['TiB', 'Tebibyte', 1099511627776], ['Mb', 'Megabit', 125000], ['Gb', 'Gigabit', 1.25e8]] },
  { id: 'pressure', name: 'Pressure', ico: '🎈', def: ['bar', 'psi'], units: [
    ['Pa', 'Pascal', 1], ['kPa', 'Kilopascal', 1e3], ['MPa', 'Megapascal', 1e6], ['bar', 'Bar', 1e5], ['mbar', 'Millibar', 100],
    ['atm', 'Atmosphere', 101325], ['psi', 'PSI', 6894.757293168], ['mmHg', 'mmHg', 133.322387415], ['inHg', 'inHg', 3386.389]] },
  { id: 'energy', name: 'Energy', ico: '⚡', def: ['kcal', 'kJ'], units: [
    ['J', 'Joule', 1], ['kJ', 'Kilojoule', 1e3], ['cal', 'Calorie', 4.184], ['kcal', 'Kilocalorie', 4184],
    ['Wh', 'Watt-hour', 3600], ['kWh', 'Kilowatt-hour', 3.6e6], ['BTU', 'BTU', 1055.05585262], ['eV', 'Electronvolt', 1.602176634e-19],
    ['ftlb', 'Foot-pound', 1.3558179483314, 'ft·lb']] },
  { id: 'power', name: 'Power', ico: '🔋', def: ['kW', 'hp'], units: [
    ['W', 'Watt', 1], ['kW', 'Kilowatt', 1e3], ['MW', 'Megawatt', 1e6], ['hp', 'Horsepower', 745.69987158227],
    ['PS', 'Metric horsepower', 735.49875], ['BTUh', 'BTU per hour', 0.29307107, 'BTU/h']] },
  { id: 'angle', name: 'Angle', ico: '📐', def: ['deg', 'rad'], units: [
    ['deg', 'Degree', 1, '°'], ['rad', 'Radian', 180 / Math.PI], ['grad', 'Gradian', 0.9], ['arcmin', 'Arcminute', 1 / 60, '′'],
    ['arcsec', 'Arcsecond', 1 / 3600, '″'], ['turn', 'Turn', 360]] },
  { id: 'fuel', name: 'Fuel', ico: '⛽', def: ['kml', 'l100'], units: [
    ['kml', 'Kilometers per liter', [v => v, v => v], 'km/L'],
    ['l100', 'Liters per 100 km', [v => 100 / v, v => 100 / v], 'L/100km'],
    ['mpgus', 'Miles per gallon (US)', [v => v * 0.425143707, v => v / 0.425143707], 'mpg'],
    ['mpguk', 'Miles per gallon (UK)', [v => v * 0.354006189, v => v / 0.354006189], 'mpg UK']] },
].map(c => ({
  ...c,
  units: c.units.map(([id, name, f, sym]) => ({
    id, name, sym: sym || id,
    toBase: Array.isArray(f) ? f[0] : v => v * f,
    fromBase: Array.isArray(f) ? f[1] : v => v / f,
  })),
}));

const POPULAR_CCY = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CNY', 'AUD', 'CAD', 'CHF', 'AED', 'SGD', 'HKD', 'SAR', 'KRW'];

// Region → currency, used only to pick a sensible default pair.
const REGION_CCY = {
  US: 'USD', IN: 'INR', GB: 'GBP', JP: 'JPY', CN: 'CNY', CA: 'CAD', AU: 'AUD', NZ: 'NZD', CH: 'CHF', AE: 'AED',
  SG: 'SGD', HK: 'HKD', KR: 'KRW', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', SA: 'SAR', PK: 'PKR', BD: 'BDT', LK: 'LKR',
  NP: 'NPR', PH: 'PHP', MY: 'MYR', ID: 'IDR', TH: 'THB', VN: 'VND', TR: 'TRY', RU: 'RUB', SE: 'SEK', NO: 'NOK',
  DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', IL: 'ILS', EG: 'EGP', NG: 'NGN', KE: 'KES', QA: 'QAR', KW: 'KWD',
  DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', IE: 'EUR', PT: 'EUR', BE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR',
};

// Currencies whose code doesn't start with the issuing country's ISO code.
const CCY_FLAG = { EUR: 'EU', ANG: 'CW', XCD: 'AG', XAF: 'CM', XOF: 'SN', XPF: 'PF', XDR: null, BTC: null };

function ccyFlag(code) {
  const cc = code in CCY_FLAG ? CCY_FLAG[code] : code.slice(0, 2);
  if (!cc || cc[0] === 'X') return '🌐';
  return String.fromCodePoint(...[...cc].map(ch => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

const ccyNames = (() => {
  try { return new Intl.DisplayNames(['en'], { type: 'currency' }); } catch (e) { return null; }
})();
function ccyName(code) {
  try { return (ccyNames && ccyNames.of(code)) || code; } catch (e) { return code; }
}
