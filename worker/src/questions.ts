import type { GameId } from '../../shared/games';

export interface Question {
  text: string;
  /** index into the game's options */
  answer: 0 | 1;
  note: string;
  /** picture shown on the TV, from web/public */
  image?: string;
  /** photo credit (licence requires attribution) */
  credit?: string;
  /** landscape picture: shown 4:3 instead of square */
  wide?: boolean;
}

// Option order matches shared/games.ts: [first, second]
export const QUESTIONS: Record<GameId, Question[]> = {
  // 0 = IKEA, 1 = Metal Band
  ikea: [
    { text: 'SKORVA', answer: 0, note: 'The steel beam that holds up the middle of an IKEA bed' },
    { text: 'SKURUP', answer: 0, note: 'A black pendant lamp' },
    { text: 'ODGER', answer: 0, note: 'A dining chair' },
    { text: 'TROFAST', answer: 0, note: "Kids' toy storage with colourful plastic boxes" },
    { text: 'GUNDE', answer: 0, note: 'A folding chair' },
    { text: 'MARDUK', answer: 1, note: 'Black metal from Norrköping, named after a Babylonian god' },
    { text: 'NAGLFAR', answer: 1, note: "Black metal from Umeå, named after the Norse ship built from dead men's nails" },
    { text: 'LIK', answer: 1, note: 'Death metal from Stockholm. The name means "corpse"' },
    { text: 'VINTERSORG', answer: 1, note: 'Folk metal from Skellefteå. The name means "winter sorrow"' },
    { text: 'MÅNEGARM', answer: 1, note: 'Viking metal from Norrtälje, named after a moon-eating wolf from Norse myth' },
  ],
  // 0 = Swedish, 1 = Gibberish
  gibberish: [
    { text: 'PLÄTTLÄTT', answer: 0, note: 'Literally "pancake-easy". Means super easy!' },
    { text: 'SKUMPAPUMPA', answer: 1, note: 'Made up. Sounds like champagne pumpkin.' },
    { text: 'KRÅKSPARK', answer: 0, note: 'Literally "crow\'s kick". Means crow\'s feet wrinkles.' },
    { text: 'GRÖTFNATT', answer: 1, note: 'Made up. Sounds like porridge madness.' },
    { text: 'BLÅBÄRSSOPPA', answer: 0, note: 'Warm blueberry soup, a classic Swedish winter drink' },
    { text: 'FLADDERMUS', answer: 0, note: 'Literally "flutter-mouse". Means a bat.' },
    { text: 'SNURRPÄRON', answer: 1, note: 'Made up. Sounds like dizzy pear.' },
    { text: 'TANDTROLL', answer: 0, note: 'Literally "tooth trolls", used to explain cavities to kids' },
    { text: 'KÄBBELKATT', answer: 1, note: 'Made up. Sounds like bickering cat.' },
    { text: 'PALTKOMA', answer: 0, note: 'Food coma, named after heavy Swedish potato dumplings' },
  ],
  // 0 = Swedish, 1 = Not Swedish
  invention: [
    { text: 'Three-Point Seatbelt', answer: 0, note: 'Invented by Nils Bohlin at Volvo in 1959, who gave the patent away for free to save lives', image: '/inv/seatbelt.jpg', credit: 'State Farm · CC BY 2.0' },
    { text: 'LEGO', answer: 1, note: 'Danish! From Billund. The brick as we know it was patented in 1958. A classic Nordic rivalry trap', image: '/inv/lego.jpg', credit: 'Benjamin D. Esham · CC BY-SA 4.0' },
    { text: 'Minecraft', answer: 0, note: 'Created by Markus "Notch" Persson in Stockholm, first released in 2009', image: '/inv/minecraft.jpg', credit: 'Xbox México · CC BY 3.0' },
    { text: 'The Computer Mouse', answer: 1, note: 'American: Douglas Engelbart built the first one in 1964, out of wood', image: '/inv/mouse.jpg', credit: 'Pixloom · CC BY-SA 4.0' },
    { text: 'Bluetooth', answer: 0, note: 'Developed at Ericsson in Lund in 1994, named after the Viking king Harald Bluetooth', image: '/inv/bluetooth.png', credit: 'Bluetooth SIG · CC0' },
    { text: 'The Zipper', answer: 0, note: 'The modern zipper was perfected in 1913 by Swedish-American Gideon Sundbäck', image: '/inv/zipper.jpg', credit: 'Jorgebarrios · CC BY-SA 3.0' },
    { text: 'The Rubik’s Cube', answer: 1, note: 'Hungarian, invented by Ernő Rubik in 1974', image: '/inv/rubik.jpg', credit: 'Lars Karlsson (Keqs) · CC BY-SA 3.0' },
    { text: 'Spotify', answer: 0, note: 'Founded in Stockholm in 2006 by Daniel Ek and Martin Lorentzon', image: '/inv/spotify.png', credit: 'Spotify · public domain' },
    { text: 'The Tetra Pak', answer: 0, note: 'Ruben Rausing founded Tetra Pak in Lund in 1951. The brick-shaped carton came in 1963', image: '/inv/tetrapak.jpg', credit: 'Asurnipal · CC BY-SA 4.0', wide: true },
    { text: 'The Paperclip', answer: 1, note: 'The classic Gem clip came from Britain in the 1890s. Norway’s Johan Vaaler patented a rival in 1899', image: '/inv/paperclip.jpg', credit: 'Dietmar Rabich · CC BY-SA 4.0' },
  ],
};
