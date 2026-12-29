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
