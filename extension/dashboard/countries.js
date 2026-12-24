// Every country by region, for the window where clients' countries are skipped. Chrome knows the names.
{
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const BY_REGION = {
    Africa: 'DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
    Asia: 'AF AM AZ BD BT BN KH CN GE HK IN ID JP KZ KG LA MO MY MV MN MM NP KP PK PH SG KR LK TW TJ TH TL TM UZ VN',
    Europe: 'AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GI GR GG HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA',
    'Middle East': 'BH IR IQ IL JO KW LB OM PS QA SA SY TR AE YE',
    'North America': 'US CA MX AG AW BS BB BZ BM KY CR CU CW DM DO SV GD GT HT HN JM NI PA PR KN LC VC TT TC VG VI',
    Oceania: 'AU NZ FJ PF GU KI MH FM NR NC PW PG WS SB TO TV VU',
    'South America': 'AR BO BR CL CO EC FK GF GY PY PE SR UY VE'
  };
  Snag.REGIONS = Object.fromEntries(Object.entries(BY_REGION).map(([region, codes]) => [region, codes.split(' ').map((c) => names.of(c).replace(/ SAR China$| \(.*\)$/, '')).sort((a, b) => a.localeCompare(b))]));
}
