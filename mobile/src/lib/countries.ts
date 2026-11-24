/* THE MARKETS KOLABO SELLS IN, and the one list every country picker in the
   mobile app reads: register, login, discover, the brief board, campaign
   targeting, the contract party form and the creator profile's location
   picker all import COUNTRIES from here.

   WHY FOUR, WHERE THERE USED TO BE SEVEN, AND WHY THIS FILE WAS A MONTH
   BEHIND. web/src/lib/countries.ts was cut to four on 23 October, read off
   the payment provider's production dashboard: those are the countries where
   money can actually move. Ghana, Cameroon and Nigeria were never payable,
   because GHS, XAF and NGN sit outside the XOF area the gateway's BCEAO
   licence covers, which makes each of them a second gateway rather than a
   configuration change (docs/PAYMENTS_FEDAPAY.md). This file kept all seven.
   Its docstring still said the two pilot markets are Benin and Togo, which
   had been wrong since Cote d'Ivoire and Senegal opened, and still carried
   the phrase the web file repudiated when it was cut: "shown for onboarding
   readiness".

   WHAT THAT COST A CREATOR. backend/app/modules/auth/service.py refuses a
   registration whose country is not in get_enabled_countries(), so choosing
   Ghana, Cameroon or Nigeria on the signup screen could not produce an
   account. Three of seven options on the first screen of the app were a dead
   end. The visitor at least gets a sentence rather than a crash, because
   errorMessages.ts carries a deliberate "fail loudly" message for exactly
   these markets, but offering the choice at all is the bug: the web file's
   own note says carrying them "offered a creator in Lagos a signup ending at
   a payout form that cannot pay them".

   TWO LISTS, AND THE SECOND IS WHY THIS WAS NOT A ONE LINE DELETION.
   ALL_COUNTRIES keeps every code this app has ever offered. A location is
   stored as one free-text "City, CC" string, so a profile created while Ghana
   was open holds "Accra, GH": if splitLocation knew only the open markets
   that profile would stop parsing and the whole string would land in the city
   field, which the creator would read as their city being "Accra, GH".
   countryName and dialFor read the full list for the same reason, so a closed
   market still renders as "Ghana" rather than as "GH" wherever a stored code
   is displayed. Closing a market must not corrupt the profiles created while
   it was open. web/src/lib/countries.ts makes the same split, as
   KNOWN_COUNTRY_CODES.

   CHANGING THIS FILE IS NOT ENOUGH ON ITS OWN. Four other places declare
   which countries exist and none derives from another: COUNTRY_CONFIG in
   backend/app/core/country_config.py, the country_configs table seeded in
   backend/app/modules/config/service.py, whatever GET /payments/config
   reports to the payout form, and web/src/lib/countries.ts. A market has to
   be opened or closed in all five. tests/countries.test.ts now holds this
   file against the web one, which is the pair that actually drifted.

   Names are per-language, which the web list does not do: "Côte d'Ivoire",
   not "Cote d'Ivoire", in a French UI. countryName(code, language) is the one
   place that choice is made and every chip row goes through it. The dial
   prefix is here too, because the phone field on mobile shows it as a hint
   next to a numeric keypad. */
export type Country = { code: string; en: string; fr: string; dial: string };

/* Every country this app has ever offered, closed markets included. Read by
   countryName, dialFor and splitLocation, and deliberately not exported: a
   picker that wants a list of markets wants COUNTRIES below. */
const ALL_COUNTRIES: Country[] = [
  { code: "BJ", en: "Benin", fr: "Bénin", dial: "+229" },
  { code: "TG", en: "Togo", fr: "Togo", dial: "+228" },
  { code: "CI", en: "Côte d'Ivoire", fr: "Côte d'Ivoire", dial: "+225" },
  { code: "GH", en: "Ghana", fr: "Ghana", dial: "+233" },
  { code: "SN", en: "Senegal", fr: "Sénégal", dial: "+221" },
  { code: "CM", en: "Cameroon", fr: "Cameroun", dial: "+237" },
  { code: "NG", en: "Nigeria", fr: "Nigéria", dial: "+234" },
];

/* The markets that are open, in the order web/src/lib/countries.ts lists
   them. This is the line a market opens or closes on. */
const OPEN_CODES = ["BJ", "TG", "CI", "SN"];

export const COUNTRIES: Country[] = ALL_COUNTRIES.filter((c) => OPEN_CODES.includes(c.code));

export function countryName(codeOrCountry: string | Country, language: string): string {
  const c = typeof codeOrCountry === "string"
    ? ALL_COUNTRIES.find((x) => x.code === codeOrCountry)
    : codeOrCountry;
  if (!c) return typeof codeOrCountry === "string" ? codeOrCountry : "";
  return language.startsWith("fr") ? c.fr : c.en;
}

export function dialFor(code: string): string {
  return ALL_COUNTRIES.find((c) => c.code === code)?.dial ?? "";
}

/* Major cities per country, feeding the city dropdown in profile setup.
   Deliberately not exhaustive: the picker always offers an "Other…" escape
   hatch back to free text, so a missing city never blocks a creator. Names
   keep their local accents.

   The closed markets keep their entries, as they do on web. They cost
   nothing, they are only reachable through a country that is no longer
   selectable, and they are what makes reopening one a single line change
   rather than a research task. */
export const CITIES: Record<string, string[]> = {
  BJ: ["Cotonou", "Porto-Novo", "Abomey-Calavi", "Parakou", "Bohicon", "Natitingou", "Ouidah", "Lokossa"],
  TG: ["Lomé", "Sokodé", "Kara", "Atakpamé", "Kpalimé", "Dapaong", "Tsévié", "Aného", "Bassar"],
  CI: ["Abidjan", "Yamoussoukro", "Bouaké", "Daloa", "San-Pédro", "Korhogo", "Man", "Gagnoa"],
  GH: ["Accra", "Kumasi", "Tamale", "Takoradi", "Cape Coast", "Tema", "Ho", "Sunyani", "Koforidua"],
  SN: ["Dakar", "Thiès", "Touba", "Saint-Louis", "Kaolack", "Ziguinchor", "Rufisque", "Mbour", "Diourbel"],
  CM: ["Douala", "Yaoundé", "Bafoussam", "Bamenda", "Garoua", "Maroua", "Ngaoundéré", "Buea", "Kumba"],
  NG: ["Lagos", "Abuja", "Kano", "Ibadan", "Port Harcourt", "Benin City", "Kaduna", "Enugu"],
};

/* The backend keeps `location` as one free-text string ("City, CC", e.g.
   "Cotonou, BJ"). Mirror of joinLocation/splitLocation in web/src/lib/
   countries.ts: compose on save, split back on load. */
export function joinLocation(city: string, countryCode: string): string | null {
  const c = city.trim();
  if (c && countryCode) return `${c}, ${countryCode}`;
  return c || countryCode || null;
}

export function splitLocation(location: string | null | undefined): { city: string; country: string } {
  if (!location) return { city: "", country: "" };
  const i = location.lastIndexOf(",");
  if (i !== -1) {
    const code = location.slice(i + 1).trim();
    /* ALL_COUNTRIES and not COUNTRIES, which is the whole point of the split
       above: a profile saved while Ghana was open still parses. */
    if (ALL_COUNTRIES.some((c) => c.code === code)) {
      return { city: location.slice(0, i).trim(), country: code };
    }
  }
  return { city: location.trim(), country: "" };
}
