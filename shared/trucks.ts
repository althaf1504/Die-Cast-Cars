/** A tow truck, and where things are on its picture, as shares of the picture's width. Wheels are [x, y, size]. */
export type Truck = {
  id: string; name: string; about: string;
  ratio: number; wheels: number[][]; boom: number; chainTop: number; chain: number; hook: number;
};
export const USUAL = "workhorse";

/** Pictures: store/public/tow/<id>.webp is the whole truck, and -body, -wheel and -hook are its moving parts. */
export const TRUCKS: Truck[] = [
  {
    id: "workhorse", name: "Old workhorse", about: "The usual truck",
    ratio: 0.4839, wheels: [[0.2339, 0.3936, 0.1715], [0.8587, 0.3963, 0.1651]], boom: 0.0151, chainTop: 0.0369, chain: 0.1913, hook: 0.2134,
  },
  {
    id: "diwali", name: "Diwali", about: "Diyas, marigolds and a deck full of crackers",
    ratio: 0.4807, wheels: [[0.2495, 0.3948, 0.1632], [0.8618, 0.3982, 0.1567]], boom: 0.017, chainTop: 0.0312, chain: 0.2152, hook: 0.2315,
  },
  {
    id: "holi", name: "Holi", about: "Colour splashes, gulal and pichkaris",
    ratio: 0.4579, wheels: [[0.2533, 0.3728, 0.1617], [0.8588, 0.3735, 0.1604]], boom: 0.0127, chainTop: 0.0287, chain: 0.2083, hook: 0.2223,
  },
  {
    id: "tricolour", name: "Independence and Republic Day", about: "Saffron, white and green balloons, kites and marigolds",
    ratio: 0.4416, wheels: [[0.2529, 0.3602, 0.1546], [0.8579, 0.3609, 0.152]], boom: 0.0138, chainTop: 0.0277, chain: 0.235, hook: 0.2478,
  },
  {
    id: "uttarayan", name: "Uttarayan", about: "Kites and firkis",
    ratio: 0.4747, wheels: [[0.276, 0.3923, 0.1566], [0.8718, 0.3943, 0.1527]], boom: 0.0147, chainTop: 0.0328, chain: 0.2182, hook: 0.236,
  },
  {
    id: "navratri", name: "Navratri", about: "Garba, dandiya and mirror work",
    ratio: 0.47, wheels: [[0.2589, 0.3862, 0.1593], [0.8818, 0.3889, 0.1529]], boom: 0.0141, chainTop: 0.0316, chain: 0.2539, hook: 0.2707,
  },
  {
    id: "ganesh", name: "Ganesh Chaturthi", about: "Hibiscus, marigolds, modaks and dhols",
    ratio: 0.4725, wheels: [[0.253, 0.3891, 0.1547], [0.8616, 0.3924, 0.1522]], boom: 0.0117, chainTop: 0.0322, chain: 0.2688, hook: 0.2862,
  },
  {
    id: "eid", name: "Eid", about: "Lanterns, dates and gifts",
    ratio: 0.4479, wheels: [[0.2734, 0.3668, 0.154], [0.8598, 0.3682, 0.1514]], boom: 0.0158, chainTop: 0.0303, chain: 0.2488, hook: 0.2643,
  },
  {
    id: "christmas", name: "Christmas", about: "A tree, a wreath and presents",
    ratio: 0.4429, wheels: [[0.2697, 0.3616, 0.1545], [0.8629, 0.3622, 0.1532]], boom: 0.0129, chainTop: 0.0245, chain: 0.1993, hook: 0.2088,
  },
  {
    id: "new-year", name: "New Year", about: "Black and gold with a mirror ball",
    ratio: 0.4321, wheels: [[0.2765, 0.3538, 0.1488], [0.8666, 0.3532, 0.1488]], boom: 0.0144, chainTop: 0.0289, chain: 0.2372, hook: 0.2513,
  },
  {
    id: "valentine", name: "Valentine's Day", about: "Roses and heart balloons",
    ratio: 0.4513, wheels: [[0.29, 0.3732, 0.147], [0.8586, 0.3739, 0.147]], boom: 0.0136, chainTop: 0.0273, chain: 0.214, hook: 0.2263,
  },
  {
    id: "truck-art", name: "Indian truck art", about: "Hand-painted peacocks and flowers",
    ratio: 0.4701, wheels: [[0.2853, 0.383, 0.1656], [0.8687, 0.387, 0.1566]], boom: 0.0146, chainTop: 0.038, chain: 0.1866, hook: 0.2096,
  },
  {
    id: "classic", name: "1930s classic", about: "Dark red with wire wheels",
    ratio: 0.4444, wheels: [[0.256, 0.3603, 0.16], [0.8899, 0.3589, 0.16]], boom: 0.013, chainTop: 0.0334, chain: 0.2079, hook: 0.2263,
  },
  {
    id: "fifties", name: "1950s American", about: "Turquoise and white with chrome",
    ratio: 0.4471, wheels: [[0.2455, 0.3653, 0.1555], [0.8448, 0.3653, 0.1542]], boom: 0.0162, chainTop: 0.0364, chain: 0.2283, hook: 0.2498,
  },
];

const todayInIndia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** The truck shoppers see now: the chosen one through its last day, then the usual one. */
export function truckNow({ truck, truck_until }: { truck: string; truck_until: string | null }) {
  const id = truck_until && truck_until < todayInIndia() ? USUAL : truck;
  return TRUCKS.find((t) => t.id === id) ?? TRUCKS[0];
}
