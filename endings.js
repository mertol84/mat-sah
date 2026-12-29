// Maturi de bază contra regelui singur, în ordinea din programele școlilor de șah.
const ENDINGS = [
  {
    id: 'mat-2t',
    n: 'Două turnuri',
    pc: 'r',
    sub: 'Matul în scară',
    idea: 'Turnurile împing regele linie cu linie până la margine.',
    f: '8/8/8/3k4/8/8/8/R3K2R',
    st: [
      'Un turn păzește o linie. Regele nu mai poate trece peste ea.',
      'Celălalt turn dă șah pe linia următoare. Regele se retrage.',
      'Turnurile fac pe rând, până la margine.',
      'Regele atacă un turn? Mută turnul departe, pe aceeași linie.',
    ],
  },
  {
    id: 'mat-dt',
    n: 'Damă și turn',
    pc: 'q',
    sub: 'Tot o scară, dar atenție la pat',
    idea: 'Dama și turnul urcă scara împreună.',
    f: '8/8/8/4k3/8/8/8/R2QK3',
    st: [
      'O piesă păzește o linie, cealaltă dă șah pe linia următoare.',
      'Ține piesele departe de rege, ca să nu le poată lua.',
      'Înainte să muți fără șah, verifică: regele mai are un câmp liber?',
    ],
  },
  {
    id: 'mat-d',
    n: 'Dama',
    pc: 'q',
    sub: 'Dama închide, regele ajută',
    idea: 'Dama singură nu poate da mat. Are nevoie de regele tău.',
    f: '8/8/8/4k3/8/8/8/3QK3',
    st: [
      'Pune dama la o săritură de cal de regele negru.',
      'Regele mută? Mută dama la fel, până când el ajunge la margine.',
      'Când e în colț, lasă-i un câmp liber. Altfel e pat!',
      'Adu regele tău aproape și dă mat cu dama apărată.',
    ],
  },
  {
    id: 'mat-t',
    n: 'Turnul',
    pc: 'r',
    sub: 'Cutia care se micșorează',
    idea: 'Turnul închide regele într-o cutie, iar regele tău o face mai mică.',
    f: '8/8/8/3k4/8/8/8/R3K3',
    st: [
      'Taie tabla cu turnul, ca regele negru să rămână închis.',
      'Adu regele tău lângă turn, ca să îl apere.',
      'Regii stau față în față, cu un câmp între ei? Dă șah din lateral. Regele negru se retrage.',
      'Nu stau încă față în față? Fă o mutare de așteptare cu turnul.',
    ],
  },
  {
    id: 'mat-2n',
    n: 'Doi nebuni',
    pc: 'b',
    sub: 'Matul se dă în colț',
    idea: 'Nebunii alăturați fac un zid pe care regele nu îl poate trece.',
    f: '8/8/8/3k4/8/8/8/2B1KB2',
    st: [
      'Pune nebunii unul lângă altul, spre centru.',
      'Adu regele tău. Fără el, nebunii nu pot da mat.',
      'Împinge regele negru la margine, apoi în colț.',
      'Înainte de fiecare mutare fără șah, verifică să nu fie pat.',
    ],
  },
  {
    id: 'mat-nc',
    n: 'Nebun și cal',
    pc: 'n',
    sub: 'Cel mai greu, lasă-l la urmă',
    idea: 'Matul se dă doar în colțul pe care îl poate ataca nebunul. Aici, cel mai aproape e a8, un colț alb.',
    f: '2k5/8/1K6/2N5/8/3B4/8/8',
    st: [
      'Ține regele tău aproape, ca regele negru să nu fugă din colț.',
      'Nebunul păzește doar câmpurile albe. Calul și regele le păzesc pe cele negre.',
      'Regele negru vrea să iasă? Închide-i întâi drumul, apoi dă șah.',
    ],
  },
];
// Rege și pion contra rege. La fiecare mutare a elevului există o singură mutare bună.
const PAWNS = [
  {
    id: 'patrat-alb',
    me: 'w',
    pc: 'p',
    n: 'Regula pătratului: fugi',
    sub: 'Pionul ajunge singur la capăt?',
    idea: 'Desenează în gând un pătrat de la pion până la ultima linie. Dacă regele negru nu poate intra în el, pionul scapă.',
    f: '8/8/8/8/2k4P/8/K7/8',
    m: 'h5 Kd5 h6 Ke6 h7 Kf7 h8=Q',
    t: [
      'Pătratul pionului de pe h4 are colțurile h4, d4, d8 și h8. Regele negru e pe c4, chiar lângă el. Cine e la mutare?',
      'Pătratul s-a micșorat: începe acum de la coloana e. Regele e tot afară. Ce faci?',
      'Regele aleargă, dar pătratul se micșorează și el.',
      'Un singur pas!',
    ],
    end: 'Regele negru nu a intrat în pătrat, așa că nu a prins pionul. Atenție: un pion de pe linia 2 poate sări două câmpuri, deci desenează pătratul de pe linia 3.',
  },
  {
    id: 'patrat-negru',
    me: 'b',
    pc: 'p',
    n: 'Regula pătratului: prinde',
    sub: 'Acum tu ești regele care aleargă',
    idea: 'Dacă regele intră în pătratul pionului, îl prinde. Mergi pe diagonală, e drumul cel mai scurt.',
    f: '8/8/8/8/3k3P/8/K7/8',
    m: 'h5 Ke5 h6 Kf6 h7 Kg7 h8=Q Kxh8',
    t: [
      'Pătratul pionului de pe h5 începe la coloana e. Intră în el!',
      'Pionul a înaintat și pătratul e mai mic. Rămâi înăuntru.',
      'Pionul mai are un pas. Păzește câmpul h8!',
      'S-a transformat în damă, dar ești lângă ea.',
    ],
    end: 'Regele a rămas mereu în pătrat și a prins pionul. Față de lecția dinainte, a pornit cu un singur câmp mai aproape.',
  },
  {
    id: 'opozitie-ia',
    me: 'w',
    pc: 'k',
    n: 'Opoziția: ia-o și păstreaz-o',
    sub: 'Regii față în față',
    idea: 'Regii stau față în față, cu un câmp între ei. Cine trebuie să mute pierde opoziția și lasă drum liber.',
    f: '8/8/2k5/8/8/2K1P3/8/8',
    m: 'Kc4 Kd6 Kd4 Ke6 Ke4',
    t: [
      'Regele negru e pe c6. Pune-te în fața lui, cu un câmp între voi.',
      'Regele negru s-a dat la o parte. Ia opoziția din nou.',
      'Încă o dată. Regele tău trebuie să fie în fața pionului.',
    ],
    end: 'Ai opoziția, iar negrul trebuie să mute. Se dă la o parte, regele tău înaintează, iar pionul vine în urma lui.',
  },
  {
    id: 'opozitie-dama',
    me: 'w',
    pc: 'k',
    n: 'Opoziția: fă drum pionului',
    sub: 'Pionul e aproape de capăt',
    idea: 'Cu opoziția îl obligi pe regele negru să plece din calea pionului.',
    f: '8/2k5/4P3/1K6/8/8/8/8',
    m: 'Kc5 Kd8 Kd6 Ke8 e7 Kf7 Kd7',
    t: [
      'Ia opoziția!',
      'Regele negru s-a retras pe ultima linie. Ia din nou opoziția.',
      'Acum poate înainta pionul. Dă el șah? Nu, și de aceea câștigi.',
      'Regele negru a trebuit să plece. Păzește câmpul e8.',
    ],
    end: 'Regele tău păzește e8 și pionul devine damă. Ține minte: dacă pionul ajunge pe linia 7 fără șah, de obicei câștigi. La pionii de pe marginile a și h regula nu merge.',
  },
  {
    id: 'opozitie-remiza',
    me: 'b',
    pc: 'k',
    n: 'Opoziția: salvează remiza',
    sub: 'Te aperi cu regele singur',
    idea: 'Când trebuie să te retragi, mergi drept înapoi, în fața pionului. Așa poți lua opoziția.',
    f: '8/4k3/8/3KP3/8/8/8/8',
    m: 'e6 Ke8 Kd6 Kd8 e7+ Ke8',
    t: [
      'Trebuie să te retragi. Care câmp îți lasă opoziția la mutarea următoare?',
      'Regele alb a venit pe d6. Pune-te în fața lui!',
      'Pionul dă șah. Stai în calea lui!',
    ],
    end: 'Remiză! Dacă regele alb apără pionul de pe e6, e pat. Dacă pleacă în altă parte, iei pionul.',
  },
];
// Regele singur ia ce poate, se ferește de matul imediat și fuge spre centru.
const defend = (G) => {
  const edge = (q) => Math.abs('abcdefgh'.indexOf(q[0]) - 3.5) + Math.abs(q[1] - 4.5);
  const score = (m) => {
    G.move(m);
    const mated = G.moves().some((s) => s.endsWith('#'));
    G.undo();
    return (m.captured ? 100 : 0) - (mated ? 50 : 0) - edge(m.to) + Math.random() / 2;
  };
  return G.moves({ verbose: true })
    .map((m) => [score(m), m])
    .sort((a, b) => b[0] - a[0])[0][1];
};
