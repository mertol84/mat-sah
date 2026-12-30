// Maturi de bază contra regelui singur, în ordinea din programele școlilor de șah.
const ENDINGS = [
  {
    id: 'mat-2t',
    n: 'Două turnuri',
    pc: 'r',
    sub: 'Matul în scară',
    idea: 'Turnurile împing regele la margine, linie cu linie.',
    f: '8/8/8/3k4/8/8/8/R3K2R',
    st: [
      'Un turn păzește o linie. Regele nu trece de ea.',
      'Celălalt turn dă șah pe linia de alături. Regele dă înapoi.',
      'Turnurile mută pe rând, până la margine.',
      'Regele atacă un turn? Mută turnul departe, pe aceeași linie.',
    ],
  },
  {
    id: 'mat-dt',
    n: 'Damă și turn',
    pc: 'q',
    sub: 'Tot o scară. Atenție la pat!',
    idea: 'Dama și turnul urcă scara pe rând.',
    f: '8/8/8/4k3/8/8/8/R2QK3',
    st: [
      'O piesă păzește o linie. Cealaltă dă șah pe linia de alături.',
      'Regele atacă o piesă? Mută piesa departe, pe aceeași linie.',
      'Ține-le pe coloane diferite. Altfel se încurcă.',
      'Muți fără șah? Vezi întâi: regele mai are un câmp liber?',
    ],
  },
  {
    id: 'mat-d',
    n: 'Dama',
    pc: 'q',
    sub: 'Dama închide, regele ajută',
    idea: 'Dama nu dă mat singură. Regele tău o ajută.',
    f: '8/8/8/4k3/8/8/8/3QK3',
    st: [
      'Pune dama la o săritură de cal de regele negru.',
      'Regele mută? Mută dama la fel. Nu e loc? Pune-o iar la o săritură de cal.',
      'Regele e la margine? Pune dama pe linia sau coloana de alături. Lasă-i un câmp liber. Altfel e pat!',
      'Adu regele tău aproape, dar nu în drumul damei. Apoi dă mat.',
    ],
  },
  {
    id: 'mat-t',
    n: 'Turnul',
    pc: 'r',
    sub: 'Cutia tot mai mică',
    idea: 'Turnul închide regele într-o cutie. Cu regele tău, cutia se face tot mai mică.',
    f: '8/8/8/3k4/8/8/8/R3K3',
    st: [
      'Pune turnul pe linia de lângă regele negru, departe de el. Regele negru rămâne închis.',
      'Adu regele tău aproape, dar rămâi sub linia turnului.',
      'Regii stau față în față, cu un câmp între ei? Dă șah cu turnul, de departe. Regele negru dă înapoi.',
      'Regii stau la o săritură de cal? Mută turnul pe linia lui, departe de rege, și așteaptă.',
      'Regele atacă turnul? Mută turnul departe, pe aceeași linie.',
    ],
  },
  {
    id: 'mat-2n',
    n: 'Doi nebuni',
    pc: 'b',
    sub: 'Închizi regele în colț',
    idea: 'Doi nebuni alături fac un zid. Regele nu trece de el.',
    f: '1k6/8/B7/8/8/4B3/8/4K3',
    st: [
      'Pune nebunii unul lângă altul, pe a6 și b6. Regele negru rămâne în colț.',
      'Adu regele tău pe c6. Fără el nu poți da mat.',
      'Mută nebunul de pe b6 înapoi, spre g1. Regele tău îi ia locul.',
      'Dă șah cu un nebun, apoi mat cu celălalt.',
      'Muți fără șah? Vezi întâi să nu fie pat.',
    ],
  },
  {
    id: 'mat-nc',
    n: 'Nebun și cal',
    pc: 'n',
    sub: 'Cel mai greu. Lasă-l la urmă',
    idea: 'Închide regele într-un colț de culoarea nebunului tău. Acolo poți forța matul. Aici e a8, un colț alb.',
    f: '1k6/8/B7/8/8/2N5/8/4K3',
    st: [
      'Pune calul pe b5. Nebunul și calul închid regele în colț.',
      'Adu regele tău pe b6. Nebunul și calul stau pe loc.',
      'Nebunul păzește numai câmpuri albe. Pe cele negre le închid regele și calul.',
      'Mută calul pe d4. De acolo ajunge pe c6.',
      'Dă șah cu o piesă, apoi mat cu cealaltă.',
      'Muți fără șah? Vezi întâi să nu fie pat.',
    ],
  },
];
// Rege și pion contra rege. La fiecare mutare a elevului există o singură mutare bună.
const PAWNS = [
  {
    id: 'patrat-alb',
    me: 'w',
    pc: 'p',
    n: 'Pătratul: fugi',
    sub: 'Ajunge pionul singur la capăt?',
    idea: 'Fă în gând un pătrat de la pion până la capăt. Regele negru nu intră în el? Pionul scapă.',
    f: '8/8/8/8/2k4P/8/K7/8',
    m: 'h5 Kd5 h6 Ke6 h7 Kf7 h8=Q',
    t: [
      'Pătratul pionului are colțurile h4, d4, d8 și h8. Regele negru e pe c4, lângă el. Cine mută?',
      'Pătratul e mai mic: începe la coloana e. Regele e tot afară. Ce faci?',
      'Regele fuge. Dar și pătratul se face mai mic.',
      'Încă un pas!',
    ],
    end: 'Regele negru nu a intrat în pătrat. Nu a prins pionul. Atenție: pionul de pe linia 2 sare două câmpuri. Fă pătratul de pe linia 3.',
  },
  {
    id: 'patrat-negru',
    me: 'b',
    pc: 'p',
    n: 'Pătratul: prinde',
    sub: 'Acum tu ești regele',
    idea: 'Regele alb e departe. Regele tău intră în pătratul pionului? Îl prinde. Mergi pe diagonală, e drumul scurt.',
    f: '8/8/8/8/3k3P/8/K7/8',
    m: 'h5 Ke5 h6 Kf6 h7 Kg7 h8=Q+ Kxh8',
    t: [
      'Pătratul pionului de pe h5 începe la coloana e. Intră în el!',
      'Pionul a mers și pătratul e mai mic. Intră iar în el.',
      'Pionul mai are un pas. Păzește h8!',
      'E damă acum, dar ești lângă ea.',
    ],
    end: 'După fiecare mutare, regele era în pătrat. Așa a prins pionul. Acum a pornit cu un câmp mai aproape.',
  },
  {
    id: 'opozitie-ia',
    me: 'w',
    pc: 'k',
    n: 'Opoziția: ia-o și ține-o',
    sub: 'Regii față în față',
    idea: 'Regii stau față în față, cu un câmp între ei. Cine mută pierde opoziția: merge la o parte sau înapoi.',
    f: '8/8/2k5/8/8/2K1P3/8/8',
    m: 'Kc4 Kd6 Kd4 Ke6 Ke4',
    t: [
      'Regele negru e pe c6. Stai în fața lui, cu un câmp între voi.',
      'Regele negru s-a dat la o parte. Ia iar opoziția.',
      'Încă o dată. Regele tău stă în fața pionului.',
    ],
    end: 'Ai opoziția și negrul mută. El se dă la o parte sau înapoi. Regele tău merge în față. La sfârșit pionul se face damă.',
  },
  {
    id: 'opozitie-dama',
    me: 'w',
    pc: 'k',
    n: 'Opoziția: fă drum pionului',
    sub: 'Pionul e aproape de capăt',
    idea: 'Cu opoziția scoți regele negru din drumul pionului.',
    f: '8/2k5/4P3/1K6/8/8/8/8',
    m: 'Kc5 Kd8 Kd6 Ke8 e7 Kf7 Kd7',
    t: [
      'Ia opoziția!',
      'Regele negru a dat înapoi pe ultima linie. Ia iar opoziția.',
      'Acum merge pionul. Dă șah? Nu, și de aceea câștigi.',
      'Regele negru a plecat. Păzește e8.',
    ],
    end: 'Regele tău păzește e8 și pionul se face damă. Ține minte: pionul ajunge pe linia 7 fără șah? Câștigi aproape mereu. La pionii a și h regula nu merge dacă regele negru e lângă colț.',
  },
  {
    id: 'opozitie-remiza',
    me: 'b',
    pc: 'k',
    n: 'Opoziția: scapă cu remiză',
    sub: 'Te aperi doar cu regele',
    idea: 'Dai înapoi? Mergi drept, în fața pionului. Așa poți lua opoziția.',
    f: '8/4k3/8/3KP3/8/8/8/8',
    m: 'e6 Ke8 Kd6 Kd8 e7+ Ke8',
    t: [
      'Trebuie să dai înapoi. Ce câmp îți lasă opoziția?',
      'Regele alb a venit pe d6. Stai în fața lui!',
      'Pionul dă șah. Stai în drumul lui!',
    ],
    end: 'Dacă regele alb merge la e6 ca să apere pionul de pe e7, este pat. Dacă pleacă, iei pionul. Remiză!',
  },
];
// Regele singur ia ce poate, întâi dama, se ferește de matul imediat și fuge spre centru.
// Nu e apărarea cea mai lungă. Cea mai slabă mutare a lui scurtează matul cu atâtea mutări:
// Două turnuri: 7. Damă și turn: 4. Dama: 4. Turnul: 7. Doi nebuni: 11. Nebun și cal: 26.
// Numai la ultimele două poate rata și o remiză. tests/verify-endings.cjs caută în toate pozițiile.
const defend = (G) => {
  const edge = (q) => Math.abs('abcdefgh'.indexOf(q[0]) - 3.5) + Math.abs(q[1] - 4.5);
  const score = (m) => {
    G.move(m);
    const mated = G.moves().some((s) => s.endsWith('#'));
    G.undo();
    const taken = m.captured ? (m.captured === 'q' ? 200 : 100) : 0;
    return taken - (mated ? 50 : 0) - edge(m.to) + Math.random() / 2;
  };
  return G.moves({ verbose: true })
    .map((m) => [score(m), m])
    .sort((a, b) => b[0] - a[0])[0][1];
};
