/**
 * The story each of our own landmarks opens to on the map (ticket 461). Keyed
 * by landmark id, so TypeScript fails the build when one is missing.
 *
 * Every fact is in one of the pages listed under `source` and `also`, read 2026-12-22.
 * The review doc, docs/blacqlist/design/landmark-stories-2026-12.md, says which
 * page each fact came from and which rest on Wikipedia alone: change both
 * together. Leave out hours, fees, enrollment and visitor counts (they go
 * stale), and say whose claim it is when a place describes itself.
 */
import type { LandmarkId } from '@/lib/map/landmarks'

export interface LandmarkStory {
  /** What the place is, in Title Case. */
  label: string
  /** Two or three sentences. */
  story: string
  /** The page behind the card's Source link, and who runs it. */
  source: { name: string; url: string }
  /** The other pages the story rests on. */
  also: readonly string[]
}

const WIKI = 'https://en.wikipedia.org/wiki/'
const wiki = (page: string) => ({ name: 'Wikipedia', url: WIKI + page })
const nps = (path: string) => ({ name: 'National Park Service', url: `https://www.nps.gov/${path}` })

export const LANDMARK_STORIES: Record<LandmarkId, LandmarkStory> = {
  // Atlanta
  'sweet-auburn': {
    label: 'Historic District',
    story:
      'During the Jim Crow years, African Americans built Sweet Auburn into a thriving neighborhood of businesses, churches and social clubs. Atlanta Life Insurance Company, founded by Alonzo Herndon in 1905, was one of those businesses. Dr. Martin Luther King Jr. was born here, on Auburn Avenue.',
    source: nps('malu/the-sweet-auburn-community.htm'),
    also: [`${WIKI}Sweet_Auburn`],
  },
  'mlk-nhp': {
    label: 'National Historical Park',
    story:
      'This park protects the home where Dr. Martin Luther King Jr. was born in 1929. It also includes Ebenezer Baptist Church, where he was baptized and later served as co-pastor. Dr. King and Coretta Scott King are laid to rest here, in a tomb set in a reflecting pool.',
    source: nps('malu/index.htm'),
    also: [`${WIKI}Martin_Luther_King_Jr._National_Historical_Park`],
  },
  auc: {
    label: 'Group of Historically Black Schools',
    story:
      "Four historically Black schools work together here: Clark Atlanta University, Morehouse College, Morehouse School of Medicine and Spelman College. Their partnership dates to 1929. The group calls itself the world's oldest and largest association of historically Black colleges and universities.",
    source: { name: 'Atlanta University Center Consortium', url: 'https://aucenter.edu/' },
    also: [],
  },

  // Houston
  'emancipation-park': {
    label: 'Historic Park',
    story:
      "In 1872, Richard Allen, Richard Brock, Jack Yates and Elias Dibble bought 10 acres here to mark the end of slavery, and the park became a place to celebrate Juneteenth. From 1922 to 1940 it was the only park in Houston for Black residents. It is now a protected city landmark, and a full renovation was finished in 2017.",
    source: wiki('Emancipation_Park_(Houston)'),
    also: ['https://epconservancy.org/about-epc/'],
  },
  tsu: {
    label: 'Historically Black University',
    story:
      'Texas Southern began in 1927 as a junior college for Black students in Houston. Texas made it a state university with a law school in 1947, after Heman Sweatt sued to enter the segregated University of Texas. The law school is now named for Thurgood Marshall.',
    source: { name: 'Texas Southern University', url: 'https://www.tsu.edu/about/history/history.php' },
    also: [],
  },
  'freedmens-town': {
    label: 'Historic District',
    story:
      "Formerly enslaved men, women and children founded Freedmen's Town in 1865, on what was then the western edge of Houston. The surrounding Fourth Ward became a center of business and culture for Black Houstonians. Most of the historic buildings have been torn down since 1985, but more than 50 historic places remain.",
    source: { name: "Houston Freedmen's Town Conservancy", url: 'https://houstonfreedmenstown.org/our-history/' },
    also: ['https://www.houstontx.gov/superneighborhoods/60'],
  },
  'project-row-houses': {
    label: 'Art and Community Space',
    story:
      'Seven artists founded Project Row Houses in 1993 and restored 22 shotgun houses from 1930 in Houston\'s Third Ward. Today it covers five city blocks and 39 structures. In its own words, it "empowers people and enriches communities through engagement, art, and direct action."',
    source: { name: 'Project Row Houses', url: 'https://projectrowhouses.org/about/about-prh' },
    also: [`${WIKI}Project_Row_Houses`],
  },

  // Chicago
  bronzeville: {
    label: 'Historic District',
    story:
      'Bronzeville grew during the Great Migration, when Black Southerners moved north to cities like Chicago. It became known as the Black Metropolis, a center of Black business, music, arts and politics. In 2023, Congress named the Bronzeville-Black Metropolis National Heritage Area.',
    source: nps('places/bronzeville-black-metropolis-national-heritage-area.htm'),
    also: [],
  },
  'victory-monument': {
    label: 'Monument',
    story:
      'This monument honors the Eighth Regiment of the Illinois National Guard, a Black regiment that served in France during World War I. A bronze panel lists the names of 137 members who died. Leonard Crunelle was the sculptor, and the monument has been a Chicago Landmark since 1998.',
    source: wiki('Victory_Monument_(Chicago)'),
    also: [
      'https://www.nps.gov/articles/chicago-s-black-metropolis-understanding-history-through-a-historic-place-teaching-with-historic-places.htm',
    ],
  },
  'roberts-temple': {
    label: 'Historic Church',
    story:
      "Emmett Till's funeral was held in this church in September 1955. He was 14, a Chicago boy lynched while visiting family in Mississippi, and his mother, Mamie Till-Mobley, insisted on an open casket so the world could see. The church is now part of the national monument, created in 2023, that carries both of their names.",
    source: wiki('Roberts_Temple_Church_of_God_in_Christ'),
    also: ['https://www.nps.gov/till/index.htm', `${WIKI}Emmett_Till`],
  },
  'dusable-museum': {
    label: 'Museum',
    story:
      "Dr. Margaret Burroughs and Charles Burroughs opened this museum in their home in 1961, as the Ebony Museum of Negro History and Art. It is now named for Jean Baptiste Point du Sable, a Black trader who was Chicago's first permanent settler who was not Native American. The museum calls itself the nation's oldest independent Black history museum.",
    source: { name: 'DuSable Museum', url: 'https://dusablemuseum.org/about-us/' },
    also: [`${WIKI}DuSable_Black_History_Museum`],
  },
  csu: {
    label: 'Predominantly Black Institution',
    story:
      "Chicago State was founded in 1867 as Cook County's first school for training teachers. The State of Illinois took it over in 1965. Today it is a public university and a Predominantly Black Institution.",
    source: wiki('Chicago_State_University'),
    also: [],
  },

  // Los Angeles
  'leimert-park': {
    label: 'Cultural District',
    story:
      'Leimert Park Village has been a home for Black art since the late 1960s, when brothers Alonzo and Dale Davis opened the Brockman Gallery to show the work of Black artists. Actor Marla Gibbs bought the neighborhood\'s theater in 1990 and renamed it the Vision Theater. The City of Los Angeles calls the area "a cornerstone of Black culture and art."',
    source: {
      name: 'City of Los Angeles Department of Cultural Affairs',
      url: 'https://sla.culture.lacity.gov/portfolio_page/leimert-park',
    },
    also: [],
  },
  caam: {
    label: 'Museum',
    story:
      "California's Legislature created this museum in 1977 to collect, preserve and share the history, art and culture of African Americans, with a focus on California and the West. Its building was designed by Black architects Jack Haywood and Vince Proby. It opened in Exposition Park during the 1984 Olympic Games.",
    source: {
      name: 'California State Assembly',
      url: 'https://abgt.assembly.ca.gov/sites/abgt.assembly.ca.gov/files/Sub_4_April_7_2015.pdf',
    },
    also: ['https://www.leginfo.ca.gov/pub/07-08/bill/sen/sb_0001-0050/scr_17_bill_20070319_chaptered.html'],
  },
  'watts-towers': {
    label: 'Public Art',
    story:
      'Italian immigrant Simon Rodia built these steel and mortar towers by himself, from 1921 to 1954. The tallest is nearly 100 feet. California State Parks calls them "a symbol of freedom, creativity, and initiative for the local African-American and Latino community and beyond."',
    source: { name: 'California State Parks', url: 'https://www.parks.ca.gov/?page_id=613' },
    also: [`${WIKI}Watts_Towers`],
  },
  cdrew: {
    label: 'Historically Black Graduate Institution',
    story:
      'This medical and health sciences school was founded in 1966, the year after the Watts uprising, to bring better health care to South Los Angeles. It is named for Dr. Charles R. Drew, whose work on blood banking in World War II helped make modern transfusions possible. It is a federally designated Historically Black Graduate Institution.',
    source: wiki('Charles_R._Drew_University_of_Medicine_and_Science'),
    also: ['https://www.cdrewu.edu/'],
  },

  // Washington DC
  'u-street': {
    label: 'Historic District',
    story:
      'By 1920, U Street was a mostly Black neighborhood full of schools, churches, businesses and theaters, once described as a "city within a city." By 1930 it was known across the country as "Black Broadway." The area joined the National Register of Historic Places in 1998.',
    source: {
      name: 'DC Office of Planning',
      url: 'https://planning.dc.gov/sites/default/files/dc/sites/op/publication/attachments/U_Street_Brochure_0.pdf',
    },
    also: [],
  },
  howard: {
    label: 'Historically Black University',
    story:
      "Congress chartered Howard University in 1867. It is named for General Oliver Otis Howard, who led the Freedmen's Bureau. Today it has 14 schools and colleges.",
    source: wiki('Howard_University'),
    also: ['https://howard.edu/'],
  },
  nmaahc: {
    label: 'Museum',
    story:
      "This is the Smithsonian's museum of African American history and culture. A 2003 law created it, and it opened in September 2016. President Barack Obama led the opening ceremony.",
    source: { name: 'National Archives', url: 'https://www.archives.gov/press/press-releases/2016/nr16-94' },
    also: [
      'https://rediscovering-black-history.blogs.archives.gov/2016/09/20/an-act-to-establish-the-national-museum-of-african-american-history-and-culture/',
      `${WIKI}National_Museum_of_African_American_History_and_Culture`,
    ],
  },
  aacwm: {
    label: 'Memorial',
    story:
      'More than 200,000 African American soldiers and sailors served in the U.S. Army and Navy during the Civil War. This memorial honors them with a wall of names and a bronze sculpture, "The Spirit of Freedom," by Ed Hamilton. It was dedicated in 1998.',
    source: nps('afam/index.htm'),
    also: [`${WIKI}African_American_Civil_War_Memorial_Museum`],
  },
  'douglass-nhs': {
    label: 'National Historic Site',
    story:
      'Frederick Douglass was born into slavery in 1818, escaped as a young man and became a leading voice in the movement to end it. He spent his last 17 years in this house, Cedar Hill. After he died, his wife, Helen Pitts Douglass, preserved it as a museum.',
    source: nps('frdo/index.htm'),
    also: [],
  },

  // New Orleans
  treme: {
    label: 'Historic Neighborhood',
    story:
      'Tremé began as a French-speaking community of Creoles of color and later became a mixed neighborhood. Early musicians such as George Lewis and Jimmie Noone lived here. The National Park Service says residents "take great pride" in their history and musical traditions.',
    source: nps('jazz/learn/historyculture/jazz-map.htm'),
    also: [],
  },
  'congo-square': {
    label: 'Historic Site',
    story:
      'On Sunday afternoons, enslaved Africans gathered here to dance, play music, worship, trade and speak their own languages. In 1817 the city limited those gatherings to this one place. The rhythms played here are at the core of early New Orleans jazz.',
    source: { name: '64 Parishes', url: 'https://64parishes.org/entry/congo-square' },
    also: [],
  },
  dillard: {
    label: 'Historically Black University',
    story:
      "Dillard joined two older schools, Straight University and New Orleans University, that served formerly enslaved people after the Civil War. It was chartered in 1930, opened in 1935 and is named for education reformer James Hardy Dillard. In 1942 it started what it calls Louisiana's first accredited bachelor's degree program in nursing.",
    source: { name: 'Dillard University', url: 'https://www.dillard.edu/about/history-traditions/' },
    also: [],
  },
  xula: {
    label: 'Historically Black University',
    story:
      'Saint Katharine Drexel founded Xavier as a high school in 1915, and it became a four-year university in 1925. Its College of Pharmacy opened in 1927. Xavier is known for the high share of African American students it places in medical schools.',
    source: { name: '64 Parishes', url: 'https://64parishes.org/entry/xavier-university' },
    also: [],
  },
  suno: {
    label: 'Historically Black University',
    story:
      'Louisiana created this branch of Southern University in 1956 to give Black students in the area a college, and it opened in 1959. It stands in Pontchartrain Park, one of the first suburban-style neighborhoods built for Black homeowners in the segregated South.',
    source: { name: 'Louisiana Legislature', url: 'https://legis.la.gov/legis/ViewDocument.aspx?d=1194375' },
    also: [`${WIKI}Southern_University_at_New_Orleans`],
  },
}

/** The city line on the card, by CITY_VIEWS slug. */
export const LANDMARK_CITIES: Record<string, string> = {
  'atlanta-ga': 'Atlanta, GA',
  'houston-tx': 'Houston, TX',
  'chicago-il': 'Chicago, IL',
  'los-angeles-ca': 'Los Angeles, CA',
  'washington-dc': 'Washington, DC',
  'new-orleans-la': 'New Orleans, LA',
}
