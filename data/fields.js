// @ts-nocheck
/* Altiora: data/fields.js. What a student could study, in three levels.
 *
 *   area        a broad discipline, such as Engineering
 *   field       a subject universities teach as a degree, such as Mechanical engineering
 *   specialism  a field with a parent. It can be a degree in its own right as well as a branch of the parent
 *
 * Nothing in this file is an entry requirement. Related school subjects, interests and related fields are general
 * academic guidance, written here. Which courses are checked, and what they ask
 * for, comes only from data/courseRequirements.js and data/requirements.
 *
 * Every field is matched to the UK classification (CAH level 3) and the US one (CIP 2020), so it can be checked
 * against them and so its links open an official search for that subject. tests/fields.test.mjs checks the links inside it. */
(function (root) {
  'use strict';
  const AltioraFields = (() => {
  const LIKES = [['ma', 'Maths and puzzles'], ['wo', 'How things work'], ['co', 'Computers and technology'], ['sc', 'Science and experiments'], ['he', 'Health, sport and the body'], ['ca', 'Helping people'], ['mi', 'How people think'],
    ['so', 'Society, politics and history'], ['mo', 'Business and money'], ['wr', 'Reading, writing and debating'], ['la', 'Languages and cultures'], ['de', 'Creating and designing'], ['mu', 'Music and performing'], ['na', 'Nature, animals and climate']];
  // Key: what a student reads, and the school subjects that count as it in any qualification.
  const SUBJECTS = {
    M: ['Mathematics', /Math|Calculus/], St: ['Statistics', /Statistics/], P: ['Physics', /Physics/], C: ['Chemistry', /Chemistry/], B: ['Biology', /Biology/], CS: ['Computer Science', /Comput|ICT|Information and Communication/], E: ['Economics', /conomics/],
    Bu: ['Business', /Business/], L: ['English', /English|Language A/], H: ['History', /^(?!AP Art).*History/], G: ['Geography', /Geography/], S: ['Psychology', /Psychology/], So: ['Sociology', /Sociology|Anthropology/], Po: ['Politics', /Politics/], Lw: ['Law', /^Law$/],
    Ph: ['Philosophy', /Philosophy|Knowledge and Inquiry/], R: ['Religious Studies', /Religious/], A: ['Art and Design', /\bArts?\b(?! History)/], D: ['Design and Technology', /Design (and )?(Applied )?Technology|Product Design/], Mu: ['Music', /Music/], Dr: ['Drama', /Drama|Theatre/], F: ['a language', /French|German|Spanish|Chinese (?!Hist)|Chinese$|Mandarin|Japanese|Malay|Tamil/],
    Md: ['Media or Film Studies', /Media|Film/], Sp: ['Physical Education', /Physical Education|Sports/], En: ['Environmental Science', /Environmental/],
  };
  const AREAS = [
    ['maths', 'Mathematics and statistics', [
      ['mathematics', 'Mathematics', 'Algebra, calculus, geometry and proof, and how they are used in science, computing and finance.', 'ma', 'wo co', 'M', '09-01-01', '27.0101', 'statistics physics cs philosophy'],
      ['statistics', 'Statistics', 'Collecting and analysing data, measuring uncertainty and testing whether a pattern is real.', 'ma', 'co sc mo', 'M St CS', '09-01-03', '27.0501', 'mathematics data-science economics public-health'],
      ['actuarial', 'Actuarial science', 'Using probability and statistics to work out financial risk, mainly for insurance and pensions.', 'ma mo', '', 'M St E', '17-01-07 09-01-03', '52.1304', 'mathematics finance'],
    ]],
    ['computing', 'Computing', [
      ['cs', 'Computer science', 'Programming, algorithms and how computer systems are designed and built.', 'co ma', 'wo', 'M CS P', '11-01-01', '11.0701', 'software-engineering computer-engineering mathematics cognitive-science'],
      ['software-engineering', 'Software engineering', 'Designing, building and testing large, reliable software, usually in teams.', 'co', 'wo de', 'CS M', '11-01-04', '14.0903', 'cs information-systems computer-engineering'],
      ['data-science', 'Data science', 'Using programming and statistics to find useful information in large sets of data.', 'co ma', 'sc mo', 'M St CS', '11-01-05 09-01-03', '30.7001', 'statistics cs bioinformatics business'],
      ['ai', 'Artificial intelligence', 'Building computer systems that learn from data, recognise patterns and make decisions.', 'co ma', 'mi', 'M CS', '11-01-05', '11.0102', 'cs data-science cognitive-science'],
      ['cybersecurity', 'Cybersecurity', 'Protecting computers, networks and data from attack, and investigating when something goes wrong.', 'co', 'ma so', 'CS M', '11-01-01 11-01-02', '11.1003', 'cs information-systems criminology'],
      ['information-systems', 'Information systems', 'How organisations use technology and data to run and make decisions.', 'co mo', '', 'CS Bu M', '11-01-03 11-01-07', '52.1201', 'cs business software-engineering'],
      ['games', 'Computer games development', 'Programming, designing and testing games, from graphics to how a game is played.', 'co de', 'wo mu', 'CS M A', '11-01-06', '11.0204', 'cs animation graphic-design'],
      ['hci', 'Human-computer interaction', 'How people use technology, and how to design it so it is easy and safe to use.', 'co mi', 'de', 'CS S D', '11-01-03', '30.3101', 'cs psychology product-design', 'cs'],
    ]],
    ['engineering', 'Engineering', [
      ['engineering', 'General engineering', 'The maths and physics shared by all engineering, often before choosing a branch.', 'wo ma', 'de', 'M P', '10-01-01', '14.0101', 'mechanical electrical civil physics'],
      ['mechanical', 'Mechanical engineering', 'Forces, materials, heat and motion, used to design machines, engines and vehicles.', 'wo', 'ma de', 'M P D', '10-01-02', '14.1901', 'aerospace robotics materials physics product-design'],
      ['electrical', 'Electrical and electronic engineering', 'Circuits, power, signals and the electronics inside devices and networks.', 'wo co', 'ma', 'M P CS', '10-01-08', '14.1001', 'computer-engineering robotics physics cs'],
      ['civil', 'Civil engineering', 'Designing and building bridges, roads, tunnels, water supplies and other structures.', 'wo', 'de na ma', 'M P G', '10-01-07', '14.0801', 'architecture environmental-engineering construction urban-planning'],
      ['chemical', 'Chemical engineering', 'Turning raw materials into products such as fuels, medicines and food, safely and at large scale.', 'wo sc', 'ma', 'M C P', '10-01-09', '14.0701', 'chemistry materials energy pharmacy'],
      ['aerospace', 'Aerospace engineering', 'Designing aircraft, spacecraft and satellites, including flight, structures and engines.', 'wo', 'ma sc', 'M P', '10-01-04', '14.0201', 'mechanical physics astrophysics'],
      ['biomedical-engineering', 'Biomedical engineering', 'Using engineering to solve medical problems, such as artificial joints, scanners and implants.', 'wo he', 'sc ca', 'M P B', '10-01-06', '14.0501', 'biomedical-sciences mechanical medicine physiotherapy'],
      ['computer-engineering', 'Computer engineering', 'Designing computer hardware and the software that runs closest to it.', 'co wo', 'ma', 'M P CS', '10-01-08', '14.0901', 'electrical cs software-engineering'],
      ['materials', 'Materials science and engineering', 'What metals, plastics, ceramics and other materials are made of, and developing new ones for different uses.', 'sc wo', '', 'P C M', '10-03-07 10-03-02', '14.1801 40.1001', 'chemistry physics mechanical'],
      ['robotics', 'Robotics and mechatronics', 'Combining mechanical parts, electronics and programming to build machines that sense and move.', 'wo co', 'de ma', 'M P CS', '10-01-08 10-01-10', '14.4201 14.4101', 'electrical mechanical ai'],
      ['industrial', 'Industrial engineering', 'Planning how factories, supply chains and services run well, using maths and management.', 'wo mo', 'ma', 'M P E', '10-01-03 09-01-02', '14.3501', 'supply-chain mechanical business', '', 'Manufacturing engineering'],
      ['environmental-engineering', 'Environmental engineering', 'Designing systems for clean water, waste, air quality and flood protection.', 'wo na', 'sc', 'M C P G', '10-01-07', '14.1401', 'civil environment energy', 'civil'],
      ['energy', 'Energy engineering', 'How electricity and heat are produced, stored and supplied, including wind, solar and nuclear power.', 'wo na', 'sc', 'M P C', '10-01-09', '14.4801', 'chemical electrical sustainability', 'engineering'],
    ]],
    ['physical', 'Physical sciences', [
      ['physics', 'Physics', 'Matter, energy and forces, from particles smaller than atoms to the whole universe.', 'sc ma', 'wo', 'M P', '07-01-01', '40.0801', 'astrophysics engineering mathematics materials'],
      ['astrophysics', 'Astronomy and astrophysics', 'Space: stars, planets and galaxies, and how the universe has changed over time.', 'sc ma', '', 'M P', '07-01-02', '40.0201 40.0202', 'physics aerospace earth', 'physics', 'Astrophysics'],
      ['chemistry', 'Chemistry', 'What substances are made of, how they react, and how to make new ones.', 'sc', 'wo ma', 'C M P', '07-02-01', '40.0501', 'chemical materials biochemistry pharmacology'],
      ['sciences', 'Natural sciences', 'Several sciences together, often specialising in one or two later.', 'sc', 'ma na', 'C B P M', '07-04-04 07-04-01 07-04-03', '30.0101', 'physics chemistry biology earth'],
      ['forensic', 'Forensic science', 'Using chemistry and biology to examine evidence from crimes.', 'sc', 'so', 'C B', '07-04-02', '43.0406', 'chemistry criminology biochemistry'],
    ]],
    ['life', 'Biological sciences', [
      ['biology', 'Biology', 'Living things, from cells and genes to whole animals, plants and ecosystems.', 'sc na', 'he', 'B C', '03-01-02 03-01-01', '26.0101', 'biochemistry ecology zoology genetics environment'],
      ['biochemistry', 'Biochemistry and molecular biology', 'The chemical reactions inside living cells, and how proteins and DNA work.', 'sc', 'he', 'C B M', '03-01-08', '26.0202 26.0204', 'chemistry biology genetics pharmacology', '', 'Biochemistry'],
      ['microbiology', 'Microbiology', 'Bacteria, viruses and fungi, how they cause disease and how they can be useful.', 'sc', 'he na', 'B C', '03-01-04', '26.0502', 'biochemistry biology biomedical-sciences public-health'],
      ['genetics', 'Genetics', 'How genes work, how they are passed on, and what happens when they change.', 'sc', 'he ma', 'B C M', '03-01-07', '26.0801', 'biochemistry biology bioinformatics medicine'],
      ['biotechnology', 'Biotechnology', 'Using cells and living organisms to make products such as medicines, crops and fuels.', 'sc', 'wo he mo', 'B C', '10-03-05', '26.1201', 'biochemistry chemical biomedical-engineering'],
      ['biomedical-sciences', 'Biomedical and health sciences', 'How the human body works, what causes disease and how it is diagnosed and treated.', 'he sc', '', 'B C', '02-05-03 02-06-01 02-05-04', '26.0102 51.0000', 'medicine biology pharmacology nursing', '', 'Biomedical science'],
      ['neuroscience', 'Neuroscience', 'How the brain and nervous system work, and how they affect behaviour and health.', 'sc mi', 'he', 'B C S', '03-01-10', '26.1501', 'psychology biomedical-sciences cognitive-science biology'],
      ['pharmacology', 'Pharmacology', 'How drugs affect the body, and how new medicines are developed and tested.', 'sc he', '', 'C B', '02-02-01 02-02-02', '26.1001', 'pharmacy biochemistry biomedical-sciences chemistry'],
      ['zoology', 'Zoology', 'Animals: their bodies, behaviour, evolution and conservation.', 'na', 'sc', 'B C', '03-01-06', '26.0701', 'biology ecology animal-science veterinary'],
      ['ecology', 'Ecology and conservation', 'How living things depend on each other and their surroundings, and how to protect them.', 'na', 'sc', 'B G En', '03-01-03', '26.1301', 'environment biology zoology geography', '', 'Ecology'],
      ['plant-science', 'Plant science', 'How plants grow, fight disease and adapt, and how to improve crops.', 'na', 'sc', 'B C', '03-01-05', '26.0301', 'biology agriculture genetics', 'biology'],
      ['marine', 'Marine biology', 'Life in the sea, and how oceans and coasts are changing.', 'na', 'sc', 'B C G', '03-01-03', '26.1302', 'biology ecology earth', 'biology'],
      ['bioinformatics', 'Bioinformatics', 'Writing programs to study biological data, such as DNA sequences.', 'co sc', 'ma', 'B M CS', '03-01-07', '26.1103', 'genetics cs data-science'],
    ]],
    ['health', 'Medicine and health', [
      ['medicine', 'Medicine', 'How the body works, and how to diagnose and treat illness.', 'he ca', 'sc', 'C B', '01-01-02', '51.1201', 'biomedical-sciences nursing dentistry pharmacy'],
      ['dentistry', 'Dentistry', 'Preventing and treating problems of the teeth, gums and mouth.', 'he ca', 'sc wo', 'C B', '01-01-04', '51.0401', 'medicine biomedical-sciences optometry'],
      ['nursing', 'Nursing', 'Caring for patients, giving treatment and planning care, with long placements in hospitals and the community.', 'ca he', '', 'B S', '02-04-01 02-04-02', '51.3801', 'medicine midwifery biomedical-sciences public-health'],
      ['midwifery', 'Midwifery', 'Caring for women and babies through pregnancy, birth and the first weeks.', 'ca he', '', 'B S', '02-04-04', '51.3401 51.3807', 'nursing medicine social-work'],
      ['pharmacy', 'Pharmacy', 'How medicines are made, how they work and how patients should use them.', 'he sc', 'ca', 'C B M', '02-02-03', '51.2001', 'pharmacology medicine chemistry'],
      ['physiotherapy', 'Physiotherapy', 'Helping people recover movement after injury or illness, using exercise and hands-on treatment.', 'he ca', '', 'B Sp P', '02-06-05', '51.2308', 'sport-science occupational-therapy nursing biology'],
      ['occupational-therapy', 'Occupational therapy', 'Helping people with illness or disability manage everyday life at home, school or work.', 'ca he', 'mi', 'B S So', '02-06-07', '51.2306', 'physiotherapy nursing psychology social-work'],
      ['speech-therapy', 'Speech and language therapy', 'Helping people who have difficulty speaking, understanding language or swallowing.', 'ca la', 'he mi', 'B S L', '02-06-01', '51.0203', 'linguistics psychology occupational-therapy', '', 'Speech and language therapy'],
      ['radiography', 'Radiography', 'Using X-rays and other scans to diagnose illness, or radiation to treat cancer.', 'he ca', 'wo', 'P B', '02-05-01', '51.0911', 'medicine biomedical-engineering nursing'],
      ['optometry', 'Optometry', 'Testing eyesight, prescribing glasses and lenses, and spotting eye disease.', 'he ca', 'sc', 'B P C', '02-06-03', '51.1701', 'medicine biomedical-sciences dentistry'],
      ['nutrition', 'Nutrition and dietetics', 'How food affects health, and how to plan diets for patients and communities.', 'he', 'sc ca', 'B C', '02-06-02', '51.3101 30.1901', 'biomedical-sciences food-science sport-science', '', 'Nutrition'],
      ['sport-science', 'Sport and exercise science', 'How the body and mind respond to exercise, and how to improve performance and health.', 'he', 'sc mi', 'B Sp S', '03-02-01', '31.0505', 'physiotherapy nutrition biomedical-sciences psychology', '', 'Sport science'],
      ['public-health', 'Public health', 'Why some groups of people are healthier than others, and how to prevent disease across a population.', 'he so', 'ca ma', 'B G So', '02-06-04', '51.2201', 'biomedical-sciences statistics social-policy geography'],
    ]],
    ['land', 'Environment, land and animals', [
      ['environment', 'Environmental science', 'How climate, water, soil and living things affect each other, and the effects people have on them.', 'na', 'sc', 'G B C En', '26-01-04', '03.0104', 'geography ecology earth environmental-engineering'],
      ['earth', 'Earth sciences and geology', 'Rocks, volcanoes, earthquakes, oceans and how the planet has changed.', 'na sc', '', 'G P C', '26-01-06', '40.0601', 'geography physics environment', '', 'Geology'],
      ['geography', 'Geography', 'Landscapes and climate, and how people live in, move between and change places.', 'na so', 'la', 'G', '26-01-01 26-01-02 26-01-03', '45.0701', 'environment urban-planning development earth'],
      ['sustainability', 'Sustainability', 'How societies can meet their needs without damaging the environment, through science, policy and business.', 'na', 'so mo', 'G E B En', '26-01-04', '30.3301', 'environment geography energy development'],
      ['agriculture', 'Agriculture', 'Growing crops and raising animals, and managing farms and land well.', 'na', 'sc mo', 'B C G', '06-01-03 06-01-02', '01.0000', 'plant-science animal-science food-science biology'],
      ['food-science', 'Food science', 'What food is made of, and how to make it safe, nutritious and long-lasting.', 'sc', 'he mo', 'C B', '06-01-07', '01.1001', 'nutrition chemistry biochemistry'],
      ['veterinary', 'Veterinary medicine', 'Preventing and treating illness in animals.', 'na he', 'sc ca', 'C B', '05-01-01', '01.8001', 'medicine animal-science zoology'],
      ['animal-science', 'Animal science', 'Animal health, behaviour, breeding and welfare.', 'na', 'sc', 'B C', '06-01-01', '01.0901', 'zoology veterinary biology agriculture'],
    ]],
    ['built', 'Architecture and planning', [
      ['architecture', 'Architecture', 'Designing buildings: drawing and making models, structures, history and how people use space.', 'de', 'wo ma', 'A M P D', '13-01-01', '04.0201', 'civil urban-planning landscape interior-design'],
      ['urban-planning', 'Urban planning', 'How towns and cities develop, including housing, transport, parks and public services.', 'so de', 'na', 'G E A', '13-01-04', '04.0301', 'architecture geography social-policy'],
      ['landscape', 'Landscape architecture', 'Designing parks, public spaces and other outdoor places.', 'de na', '', 'A G B', '13-01-03', '04.0601', 'architecture urban-planning ecology'],
      ['construction', 'Construction and surveying', 'Planning, costing and managing building projects, and measuring land and property.', 'wo mo', '', 'M D Bu', '13-01-02', '52.2001', 'civil architecture real-estate', '', 'Quantity surveying'],
      ['interior-design', 'Interior design', 'Designing the inside of homes, shops and public buildings.', 'de', '', 'A D', '25-01-03', '50.0408', 'architecture product-design'],
    ]],
    ['social', 'Social sciences', [
      ['economics', 'Economics', 'How people, businesses and governments make choices, and why prices, jobs and incomes change.', 'mo so', 'ma mi', 'M E', '15-02-01', '45.0601', 'finance politics business statistics'],
      ['behavioural-economics', 'Behavioural economics', 'How psychology influences economic decisions, such as saving, spending and taking risks.', 'mi mo', 'so', 'E S M', '15-02-01', '45.0601', 'economics psychology marketing', 'economics'],
      ['psychology', 'Psychology', 'How people think, feel and behave, studied through experiments and evidence.', 'mi', 'sc ca he', 'S B M', '04-01-01 04-01-02 04-01-03', '42.0101', 'neuroscience cognitive-science sociology education'],
      ['cognitive-science', 'Cognitive science', 'How the mind works, combining psychology, computing, linguistics, philosophy and neuroscience.', 'mi co', 'sc la', 'S CS M Ph', '04-01-05', '30.2501', 'psychology neuroscience ai linguistics'],
      ['sociology', 'Sociology', 'How societies are organised, and how class, gender, race and family shape people’s lives.', 'so', 'mi wr', 'So H S', '15-01-02', '45.1101', 'anthropology social-policy criminology politics'],
      ['anthropology', 'Anthropology', 'How people live in different cultures, often by spending time in a community.', 'la so', 'mi', 'So H G', '15-01-04', '45.0201', 'sociology human-sciences archaeology area-studies'],
      ['human-sciences', 'Human sciences', 'Human evolution, health and society, using both biology and social science.', 'so sc', 'mi he la', 'B G So S', '15-01-04 15-01-01', '30.2701', 'anthropology biology psychology geography'],
      ['criminology', 'Criminology', 'Why crime happens, how it affects people, and how police, courts and prisons respond.', 'so', 'mi ca', 'So S Lw', '15-01-02', '45.0401', 'law sociology psychology forensic'],
      ['social-policy', 'Social policy', 'How governments deal with housing, health, education and poverty, and whether it works.', 'so', 'ca wr', 'So Po E', '15-01-03', '44.0501', 'politics sociology economics public-health'],
      ['development', 'International development', 'Why living standards differ between countries, and how to reduce poverty.', 'so', 'ca la mo na', 'G E Po', '15-01-05', '45.0604', 'economics geography politics anthropology'],
    ]],
    ['law-politics', 'Law and politics', [
      ['law', 'Law', 'How laws are made and interpreted, and how to argue from real cases.', 'wr so', '', 'L H Lw', '16-01-01', '22.0000 22.0101', 'politics criminology philosophy history'],
      ['politics', 'Politics', 'How governments work, how power is won and used, and the ideas behind it.', 'so wr', '', 'Po H E', '15-03-01', '45.1001', 'law economics history international-relations social-policy'],
      ['international-relations', 'International relations', 'How countries deal with each other, including war, trade, diplomacy and human rights.', 'so', 'la wr', 'Po H G F', '15-03-01', '45.0901', 'politics area-studies history development'],
      ['ppe', 'Philosophy, politics and economics', 'Three subjects studied together, often called PPE, to understand how societies make decisions.', 'so wr', 'mo ma', 'H E M Po', '15-03-01 15-02-01 20-02-01', '30.5101', 'politics economics philosophy', '', 'Philosophy politics economics'],
    ]],
    ['business', 'Business and finance', [
      ['business', 'Business and management', 'How organisations are run, including people, money, marketing and strategy.', 'mo', 'so', 'Bu E M', '17-01-01 17-01-02 17-01-04', '52.0201', 'economics finance accounting information-systems'],
      ['finance', 'Finance', 'How people, companies and investors raise, manage and invest money.', 'mo ma', '', 'M E', '17-01-07', '52.0801', 'economics accounting mathematics business'],
      ['accounting', 'Accounting', 'Recording, checking and explaining the money that moves through an organisation.', 'mo', 'ma', 'M E Bu', '17-01-08', '52.0301', 'finance business economics'],
      ['marketing', 'Marketing', 'Understanding what customers want, and how to price, promote and sell products.', 'mo', 'mi de wr', 'Bu S E', '17-01-03', '52.1401', 'business psychology media'],
      ['quant-finance', 'Quantitative finance', 'Using advanced maths and programming to price investments and manage risk.', 'ma mo', 'co', 'M E CS', '17-01-07', '27.0305', 'finance mathematics data-science', 'finance', 'Mathematical finance'],
      ['entrepreneurship', 'Entrepreneurship', 'Starting and growing a business, from testing an idea to finding money and customers.', 'mo', 'de', 'Bu E', '17-01-04', '52.0701', 'business marketing product-design', 'business'],
      ['human-resources', 'Human resource management', 'Hiring, training, paying and supporting the people in an organisation.', 'mo', 'ca mi', 'Bu S', '17-01-05', '52.1001', 'business psychology', 'business'],
      ['supply-chain', 'Operations and supply chains', 'How goods and services are made, stored and delivered on time.', 'mo', 'wo ma', 'Bu M G', '17-01-04 17-01-06', '52.0203', 'business industrial', 'business', 'Supply chain'],
      ['real-estate', 'Real estate and land economy', 'How land and buildings are valued, bought, managed and regulated.', 'mo', 'na so', 'E G M', '13-01-02 06-01-04', '52.1501', 'finance economics urban-planning construction', '', 'Real estate'],
      ['hospitality', 'Tourism, hospitality and events', 'Running hotels, travel businesses and events.', 'mo la', 'ca', 'Bu G F', '17-01-06', '52.0901 52.0903', 'business marketing geography', '', 'Hospitality'],
    ]],
    ['humanities', 'Humanities', [
      ['history', 'History', 'How societies changed in the past, using documents and other evidence to explain why.', 'so wr', 'la', 'H L', '20-01-01', '54.0101', 'politics classics archaeology law'],
      ['philosophy', 'Philosophy', 'Questions about knowledge, right and wrong, mind and logic, and how to argue about them clearly.', 'wr', 'ma mi so', 'Ph L M R', '20-02-01', '38.0101', 'ppe religion mathematics law'],
      ['classics', 'Classics', 'The languages, literature, history and ideas of ancient Greece and Rome.', 'la wr', 'so', 'H L F', '20-01-05', '16.1200', 'history archaeology languages philosophy'],
      ['archaeology', 'Archaeology', 'The human past, studied through objects, buildings and remains that people left behind.', 'so', 'sc na la', 'H G C', '20-01-03', '45.0301', 'history anthropology classics earth'],
      ['art-history', 'History of art', 'Paintings, buildings and objects: who made them, how, and what they meant at the time.', 'de so', 'wr la', 'H A L', '20-01-02', '50.0703', 'history fine-art architecture'],
      ['religion', 'Theology and religious studies', 'The beliefs, texts, history and practices of the world’s religions.', 'la wr', 'so', 'R H Ph', '20-02-02', '38.0201', 'philosophy history anthropology', '', 'Theology'],
      ['liberal-arts', 'Liberal arts', 'A broad degree combining subjects from the arts, humanities, social sciences and sometimes science.', 'wr so', 'la ma', 'L H', '23-01-04 23-01-03', '24.0101', 'history philosophy politics english'],
    ]],
    ['languages', 'Languages and literature', [
      ['english', 'English literature', 'Reading novels, plays and poetry closely, and how they relate to the time they were written.', 'wr', 'la mu', 'L H Dr', '19-01-03 19-01-01', '23.0101', 'creative-writing history drama linguistics'],
      ['creative-writing', 'Creative writing', 'Writing fiction, poetry or scripts, and improving them through feedback.', 'wr', 'de mu', 'L Dr', '19-01-05', '23.1302', 'english journalism film'],
      ['languages', 'Modern languages', 'Learning one or more languages to a high level, with the literature, film and history of where they are spoken.', 'la', 'wr so', 'F L H', '19-04-01 19-04-02 19-04-03 19-04-04 19-04-05', '16.0101', 'linguistics area-studies international-relations translation', '', 'Modern languages'],
      ['linguistics', 'Linguistics', 'How languages work: sounds, grammar and meaning, and how people learn and use them.', 'la', 'mi co ma', 'L F M', '19-01-07 19-01-02', '16.0102', 'languages psychology speech-therapy'],
      ['computational-linguistics', 'Computational linguistics', 'Programming computers to process speech and text, as in translation tools and voice assistants.', 'co la', 'ma', 'M CS L F', '19-01-07', '30.4801', 'linguistics cs ai', 'linguistics'],
      ['area-studies', 'Area studies', 'One region of the world, such as the Middle East or East Asia: its languages, history and politics.', 'la so', 'wr', 'F H Po', '19-04-06 19-04-07 19-04-08', '05.0104 05.0108', 'languages history international-relations', '', 'Asian studies'],
      ['translation', 'Translation and interpreting', 'Turning writing and speech from one language into another accurately.', 'la', 'wr', 'F L', '19-04-09', '16.0103', 'languages linguistics international-relations', 'languages', 'Translation'],
    ]],
    ['arts', 'Art, design and media', [
      ['fine-art', 'Fine art', 'Making your own work in painting, sculpture, print, video or other forms, and explaining it.', 'de', '', 'A', '25-01-02', '50.0702', 'art-history animation film'],
      ['graphic-design', 'Graphic design', 'Using type, images and layout to communicate, in print and on screen.', 'de', 'co', 'A D', '25-01-03', '50.0409', 'animation media marketing'],
      ['product-design', 'Product design', 'Designing and making everyday products, from first sketches to working prototypes.', 'de wo', 'mo', 'D A M P', '25-01-03 10-01-03', '50.0404', 'mechanical architecture hci'],
      ['fashion', 'Fashion', 'Designing and making clothes, and how the fashion business works.', 'de', 'mo', 'A D Bu', '25-01-03', '50.0407', 'marketing graphic-design fine-art'],
      ['animation', 'Animation and illustration', 'Drawing and creating images and moving characters for books, film and games.', 'de', 'co mu', 'A CS', '25-01-04 25-01-03 11-01-06', '10.0304 50.0410', 'games graphic-design film', '', 'Animation'],
      ['film', 'Film and photography', 'Making and studying films and photographs, including camera work, editing and history.', 'de', 'mu wr', 'Md A L', '25-01-04', '50.0601 50.0605', 'media animation drama', '', 'Film'],
      ['media', 'Media and communications', 'How news, social media, television and advertising are made, and how they influence people.', 'wr so', 'de mi', 'Md L So', '24-01-05 24-01-02', '09.0102 09.0100', 'journalism marketing film sociology', '', 'Media communications'],
      ['journalism', 'Journalism', 'Finding, checking and reporting news in writing, audio and video.', 'wr so', '', 'L Po H Md', '24-01-04', '09.0401', 'media politics english'],
    ]],
    ['performing', 'Music and performing arts', [
      ['music', 'Music', 'Performing, composing and studying music from different times and cultures.', 'mu', 'la', 'Mu', '25-02-02', '50.0901', 'music-technology drama history'],
      ['music-technology', 'Music technology', 'Recording, producing and creating sound with software and electronics.', 'mu co', 'wo', 'Mu P M CS', '25-02-02', '50.0913', 'music electrical film'],
      ['drama', 'Drama and theatre', 'Acting, directing and staging plays, and studying how theatre has changed.', 'mu', 'wr de', 'Dr L', '25-02-03 25-02-01', '50.0501', 'english film dance'],
      ['dance', 'Dance', 'Performing and creating dance, and studying its history and the science of movement.', 'mu', 'he', 'Dr Mu Sp', '25-02-04', '50.0301', 'drama music sport-science'],
    ]],
    ['education', 'Education and social work', [
      ['education', 'Education', 'How people learn, how schools work and why results differ. It may not include a teaching qualification.', 'ca', 'mi so', 'S So L', '22-01-01 15-04-02', '13.0101', 'psychology teaching sociology', '', 'Education studies'],
      ['teaching', 'Teaching', 'Learning to teach, with time spent working in schools. In some countries you train after a first degree.', 'ca', 'wr so', 'L M', '22-01-02', '13.1202 13.1205', 'education psychology english', '', 'Primary teaching'],
      ['social-work', 'Social work', 'Supporting children, adults and families through difficult times, with placements alongside social workers.', 'ca', 'so mi', 'So S Lw', '15-04-01', '44.0701', 'sociology psychology social-policy nursing'],
    ]],
  ];

  // What a student who picks this interest would expect to see, in that order. taxonomy-check.mjs holds the order it must give.
  const LEAD = {
    ma: 'mathematics statistics economics physics cs actuarial data-science finance', wo: 'mechanical electrical civil engineering physics aerospace chemical robotics', co: 'cs software-engineering ai cybersecurity data-science computer-engineering games information-systems', sc: 'biology chemistry physics biochemistry sciences biomedical-sciences genetics',
    he: 'medicine nursing sport-science physiotherapy biomedical-sciences pharmacy nutrition dentistry', ca: 'nursing medicine teaching social-work psychology occupational-therapy physiotherapy midwifery', mi: 'psychology neuroscience philosophy cognitive-science sociology', so: 'history politics sociology law international-relations economics geography criminology',
    mo: 'business economics finance accounting marketing entrepreneurship', wr: 'english law history journalism philosophy politics creative-writing media', la: 'languages linguistics area-studies international-relations translation classics anthropology', de: 'graphic-design architecture product-design fine-art fashion animation interior-design film',
    mu: 'music drama dance music-technology', na: 'biology environment zoology geography ecology veterinary marine',
  };
  // How early a field comes in any interest's list: 10 for a first place. With subjects alone, it puts familiar fields first.
  const EXPECTED = {};
  Object.values(LEAD).forEach(l => l.split(' ').forEach((f, at) => { EXPECTED[f] = Math.max(EXPECTED[f] ?? 0, 10 - at); }));
  // Regulated work: a degree in a neighbouring subject doesn't lead into it, so none is ever offered in its place.
  const REGULATED = new Set('medicine dentistry nursing midwifery pharmacy physiotherapy occupational-therapy speech-therapy radiography optometry nutrition veterinary architecture social-work teaching'.split(' '));
  // Typical first topics. General guidance, waiting for the owners' approval like the descriptions.
  const STUDY = {
    mathematics: 'calculus, algebra, proof, probability', statistics: 'probability, data analysis, modelling, programming', actuarial: 'probability, statistics, finance, economics', cs: 'programming, algorithms, computer systems, maths for computing', 'software-engineering': 'programming, software design, testing, team projects', 'data-science': 'statistics, programming, databases, machine learning', ai: 'programming, maths, machine learning, robotics', cybersecurity: 'networks, programming, encryption, investigating attacks', 'information-systems': 'databases, programming, business processes, project management', games: 'programming, game design, 3D graphics, team projects', hci: 'interface design, psychology, programming, testing with users',
    engineering: 'maths, mechanics, electronics, materials, design projects', mechanical: 'mechanics, thermodynamics, materials, design projects', electrical: 'circuits, electronics, signals, programming', civil: 'structures, materials, soil, water', chemical: 'chemistry, heat and fluids, reactions, process design', aerospace: 'aerodynamics, structures, engines, flight control', 'biomedical-engineering': 'anatomy, mechanics, electronics, materials for the body', 'computer-engineering': 'digital circuits, processors, programming, networks', materials: 'structure of materials, mechanics, chemistry, lab work', robotics: 'mechanics, electronics, programming, control', industrial: 'operations, statistics, production systems, management', 'environmental-engineering': 'water treatment, chemistry, air quality, design projects', energy: 'thermodynamics, electrical power, renewables, energy storage',
    physics: 'mechanics, electricity and magnetism, quantum physics, lab work', astrophysics: 'physics, maths, stars and galaxies, telescope data', chemistry: 'organic, inorganic and physical chemistry, lab work', sciences: 'a choice of sciences, maths, lab work', forensic: 'analytical chemistry, biology, evidence, lab work',
    biology: 'cells, genetics, evolution, ecology, lab work', biochemistry: 'proteins, DNA, metabolism, lab work', microbiology: 'bacteria, viruses, immunity, lab work', genetics: 'inheritance, DNA, gene editing, lab work', biotechnology: 'cell biology, genetic engineering, production, lab work', 'biomedical-sciences': 'anatomy, physiology, disease, lab work', neuroscience: 'brain anatomy, nerve cells, behaviour, lab work', pharmacology: 'drug action, physiology, side effects and poisons, lab work', zoology: 'animal behaviour, evolution, physiology, fieldwork', ecology: 'ecosystems, conservation, statistics, fieldwork', 'plant-science': 'plant biology, genetics, crops, lab work', marine: 'ocean life, oceanography, conservation, fieldwork', bioinformatics: 'genetics, programming, statistics, databases',
    medicine: 'anatomy, physiology, disease, time with patients', dentistry: 'anatomy, oral health, practical skills, time with patients', nursing: 'anatomy, patient care, medicines, long placements', midwifery: 'pregnancy and birth, newborn care, long placements', pharmacy: 'chemistry, how drugs work, patient care, placements', physiotherapy: 'anatomy, movement, treatment skills, placements', 'occupational-therapy': 'anatomy, psychology, daily living skills, placements', 'speech-therapy': 'speech and language, anatomy, psychology, placements', radiography: 'anatomy, imaging, radiation physics, placements', optometry: 'optics, eye anatomy, eye disease, time with patients', nutrition: 'human nutrition, biochemistry, physiology, health', 'sport-science': 'physiology, how the body moves, psychology, lab work', 'public-health': 'causes of disease, statistics, health policy, society',
    environment: 'climate, ecosystems, pollution, fieldwork', earth: 'rocks, plate tectonics, fossils, fieldwork', geography: 'climate, cities, development, mapping, fieldwork', sustainability: 'climate, policy, economics, environmental science', agriculture: 'crops, livestock, soil, farm business', 'food-science': 'food chemistry, microbiology, nutrition, production', veterinary: 'animal anatomy, disease, surgery, placements', 'animal-science': 'animal physiology, behaviour, nutrition, breeding',
    architecture: 'design projects, structures, history of buildings, models', 'urban-planning': 'planning law, housing, transport, design', landscape: 'design projects, plants, ecology, drawing', construction: 'building methods, cost, contract law, project management', 'interior-design': 'design projects, drawing, materials, lighting',
    economics: 'choices by people and firms, how whole economies work, maths, statistics', 'behavioural-economics': 'economics, psychology, statistics, experiments', psychology: 'the brain, development, social behaviour, statistics', 'cognitive-science': 'psychology, programming, linguistics, the brain', sociology: 'inequality, family, identity, research methods', anthropology: 'cultures, family structures, religion, fieldwork', 'human-sciences': 'evolution, genetics, population, society', criminology: 'causes of crime, policing, prisons, research methods', 'social-policy': 'welfare, health, education, research methods', development: 'poverty, economics, politics, research methods',
    law: 'contract, criminal and public law, reading cases', politics: 'political ideas, governments, elections, research methods', 'international-relations': 'diplomacy, conflict, trade, world history', ppe: 'logic, political ideas, economics, statistics',
    business: 'management, accounting, marketing, strategy', finance: 'investment, company finance, accounting, statistics', accounting: 'financial accounts, tax, auditing, finance', marketing: 'consumer behaviour, research, branding, digital marketing', 'quant-finance': 'probability, calculus, programming, financial markets', entrepreneurship: 'business planning, finance, marketing, starting a project', 'human-resources': 'recruitment, employment law, behaviour at work', 'supply-chain': 'operations, logistics, purchasing, data analysis', 'real-estate': 'valuation, property law, finance, planning', hospitality: 'operations, marketing, finance, placements',
    history: 'periods and places you choose, sources, essay writing', philosophy: 'ethics, logic, mind, essay writing', classics: 'Latin or Greek, literature, ancient history', archaeology: 'excavation, ancient objects, past societies, lab work', 'art-history': 'looking at works closely, periods, museums, essay writing', religion: 'sacred texts, history, ethics, essay writing', 'liberal-arts': 'subjects you choose, then one main subject',
    english: 'novels, poetry, plays, criticism', 'creative-writing': 'fiction, poetry, scripts, feedback workshops', languages: 'language classes, literature, culture, often time abroad', linguistics: 'sounds, grammar, meaning, how children learn language', 'computational-linguistics': 'grammar, programming, statistics, speech technology', 'area-studies': 'a language, history, politics, culture', translation: 'language classes, translation practice, interpreting',
    'fine-art': 'studio work, exhibitions, art theory', 'graphic-design': 'typography, layout, branding, studio projects', 'product-design': 'sketching, prototypes, materials, studio projects', fashion: 'pattern cutting, textiles, design projects, the industry', animation: 'drawing, 2D and 3D animation, storytelling', film: 'camera work, editing, film history, projects', media: 'media theory, audiences, production, research', journalism: 'reporting, media law, writing, audio and video',
    music: 'performance, composition, theory, history', 'music-technology': 'recording, sound design, acoustics, production', drama: 'acting, directing, theatre history, productions', dance: 'technique, choreography, dance history, performance',
    education: 'how children learn, school systems, inequality, policy', teaching: 'subject teaching, child development, school placements', 'social-work': 'social policy, law, child and adult care, placements',
  };
  // Discover Uni matches any word it is given, so each search uses the one word that belongs to the subject.
  const UK_WORD = {
    actuarial: 'Actuarial', cs: 'Computing', 'software-engineering': 'Software', 'data-science': 'Data', ai: 'Artificial', cybersecurity: 'Cyber', games: 'Games', hci: 'Interaction', mechanical: 'Mechanical', electrical: 'Electronic', civil: 'Civil', chemical: 'Chemical', aerospace: 'Aerospace',
    'biomedical-engineering': 'Biomedical', materials: 'Materials', robotics: 'Robotics', industrial: 'Manufacturing', 'environmental-engineering': 'Environmental', energy: 'Energy', sciences: 'Natural', forensic: 'Forensic', 'biomedical-sciences': 'Biomedical', 'plant-science': 'Plant', marine: 'Marine',
    'occupational-therapy': 'Occupational', 'speech-therapy': 'Speech', 'sport-science': 'Sport', environment: 'Environmental', 'food-science': 'Food', veterinary: 'Veterinary', 'animal-science': 'Animal', 'urban-planning': 'Planning', landscape: 'Landscape', construction: 'Surveying', 'interior-design': 'Interior',
    'behavioural-economics': 'Behavioural', 'cognitive-science': 'Cognitive', 'social-policy': 'Policy', development: 'Development', 'international-relations': 'International', business: 'Business', 'human-resources': 'Resource', 'supply-chain': 'Supply', 'real-estate': 'Estate', 'liberal-arts': 'Liberal',
    english: 'Literature', 'creative-writing': 'Writing', languages: 'Languages', 'computational-linguistics': 'Computational', 'graphic-design': 'Graphic', 'product-design': 'Product', media: 'Media', drama: 'Drama', education: 'Education', teaching: 'Teaching',
  };
  // The site matches any one word, so these searches also bring up other subjects.
  const LOOSE = new Set('art-history human-sciences public-health ppe area-studies data-science sciences urban-planning social-policy development international-relations product-design supply-chain liberal-arts human-resources hci energy computational-linguistics speech-therapy environmental-engineering biomedical-sciences biomedical-engineering'.split(' '));
  // Where the route differs by country. A search for US bachelor's degrees would mislead for the first group.
  const AFTER = 'Usually after a first degree in another subject';
  const LATER = { ...Object.fromEntries('medicine dentistry veterinary optometry physiotherapy occupational-therapy speech-therapy law'.split(' ').map(k => [k, ['the US and Canada', AFTER]])), midwifery: ['the US', AFTER] };
  const words = t => t.split(' ').filter(Boolean), list = [], areas = [];
  for (const [id, name, rows] of AREAS) {
    const fields = rows.map(([fid, title, text, strong, also, school, cah, cip, near, parent = '', uk = title]) => ({ id: fid, name: title, line: text, area: id, parent, strong: words(strong), also: words(also), school: words(school), cah: words(cah), cip: words(cip), near: words(near), uk, later: LATER[fid] ?? null, study: STUDY[fid] ?? '', regulated: REGULATED.has(fid), loose: LOOSE.has(fid) }));
    areas.push({ id, name, fields }); list.push(...fields);
  }
  const byId = id => list.find(x => x.id === id), areaOf = i => areas.find(a => a.id === i.area), under = i => list.filter(x => x.parent === i.id);
  const studies = (k, subjects) => subjects.some(s => SUBJECTS[k][1].test(s));
  // Hong Kong's compulsory English and Citizenship are taken by everyone, so they say nothing about a student.
  const real = subjects => (subjects.includes('Mathematics Compulsory Part') ? subjects.filter(s => s !== 'English Language') : subjects);
  const school = i => i.school.map(k => SUBJECTS[k][0]), shared = (i, subjects) => i.school.filter(k => studies(k, real(subjects))).map(k => SUBJECTS[k][0]);

  /* ─── The checked courses ───
   * alone    the degree is this field         joint    taught with another subject, both in its name
   * own      both of those                     inside   a wider degree whose university names this as a branch, option or major */
  const HOME = { engineering: 'engineering', cs: 'cs', mathematics: 'mathematics', economics: 'economics', business: 'business', sciences: 'sciences', medicine: 'medicine', psychology: 'psychology', law: 'law', architecture: 'architecture' };
  const BY_NAME = [[/^(Mechanical Eng|Mechanical & Aero|Engineering \(Mech)/, 'mechanical'], [/^(Electrical|Engineering \(Elec)/, 'electrical'], [/^Civil Eng/, 'civil'], [/^Chemical Eng/, 'chemical'], [/^Biomedical Eng/, 'biomedical-engineering'], [/^Accounting/, 'accounting'], [/^Finance/, 'finance'], [/^Quantitative Fin/, 'quant-finance'],
    [/^Politics|^Government|^Political/, 'politics'], [/^Philosophy, Politics/, 'ppe'], [/^History/, 'history'], [/^Nursing/, 'nursing'], [/^Pharmacy/, 'pharmacy'], [/^(Biomedical Sci|Health Sci|Medical Sci)/, 'biomedical-sciences'], [/^Life Sci/, 'biology'], [/^(Biochem|Molecular)/, 'biochemistry'], [/^Physics/, 'physics'], [/^Art, Design/, 'fine-art']];
  const EXCEPT = { 'us-cs-berkeley': 'cs' };
  const home = c => EXCEPT[c.id] ?? BY_NAME.find(([p]) => p.test(c.name))?.[1] ?? HOME[c.category];
  const JOINT = { 'us-engineering-princeton': 'aerospace', 'us-engineering-cmu': 'computer-engineering', 'us-engineering-mit': 'cs', 'us-cs-berkeley': 'electrical', 'es-cs-ie': 'ai', 'hk-cs-polyu': 'ai', 'uk-accounting-bath': 'finance', 'uk-accounting-lse': 'finance', 'uk-accounting-manchester': 'finance', 'uk-accounting-warwick': 'finance', 'ca-business-waterloo': 'finance',
    'hk-economics-hku': 'finance', 'uk-ppe-oxford': 'politics economics philosophy', 'uk-politics-lse': 'economics', 'uk-economics-oxford': 'business', 'us-business-cornell': 'economics', 'ie-business-trinity': 'economics', 'hk-economics-cityu': 'business', 'sg-architecture-ntu': 'media' };
  // [course, { field: the words on the university's own page }]. Each was found word for word on the page on 24 December 2026.
  const INSIDE = [
    ['uk-engineering-cambridge', { aerospace: 'Aerospace and Aerothermal Engineering', 'biomedical-engineering': 'Bioengineering', civil: 'Civil, Structural and Environmental Engineering', electrical: 'Electrical and Electronic Engineering', 'computer-engineering': 'Information and Computer Engineering', energy: 'Energy, Sustainability and the Environment', mechanical: 'Mechanical Engineering' }],
    ['uk-naturalsciences-cambridge', { astrophysics: 'Astronomy', biochemistry: 'Biochemistry', chemistry: 'Chemistry', earth: 'Earth Sciences', genetics: 'Genetics', materials: 'Materials Science and Metallurgy', pharmacology: 'Pharmacology', physics: 'Physics', neuroscience: 'Physiology, Development and Neuroscience', 'plant-science': 'Plant Sciences', zoology: 'Zoology' }],
    ['ca-engineering-waterloo', { 'biomedical-engineering': 'Biomedical Engineering', chemical: 'Chemical Engineering', civil: 'Civil Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electrical Engineering', 'environmental-engineering': 'Environmental Engineering', mechanical: 'Mechanical Engineering', robotics: 'Mechatronics Engineering', 'software-engineering': 'Software Engineering' }],
    ['ca-engineering-mcmaster', { chemical: 'Chemical Engineering', 'biomedical-engineering': 'Chemical and Bioengineering', civil: 'Civil Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electrical Engineering', materials: 'Materials Engineering', mechanical: 'Mechanical Engineering', robotics: 'Mechatronics Engineering', 'software-engineering': 'Software Engineering' }],
    ['ca-engineering-queens', { chemical: 'Chemical Engineering', civil: 'Civil Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electrical Engineering', mechanical: 'Mechanical Engineering', robotics: 'Mechatronics and Robotics' }],
    ['ca-engineering-mcgill', { 'biomedical-engineering': 'Bioengineering', chemical: 'Chemical Engineering', civil: 'Civil Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electrical Engineering', materials: 'Materials Engineering', mechanical: 'Mechanical Engineering', 'software-engineering': 'Software Engineering' }],
    ['hk-engineering-hkust', { aerospace: 'BEng in Aerospace Engineering', 'biomedical-engineering': 'BEng in Bioengineering', chemical: 'BEng in Chemical Engineering', civil: 'BEng in Civil Engineering', 'computer-engineering': 'BEng in Computer Engineering', electrical: 'BEng in Electronic Engineering', energy: 'BEng in Energy & Environmental Engineering', industrial: 'BEng in Industrial Engineering', mechanical: 'BEng in Mechanical Engineering' }],
    ['hk-engineering-hku', { civil: 'Bachelor of Engineering in Civil Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electrical Engineering', mechanical: 'Bachelor of Engineering in Mechanical Engineering', robotics: 'Bachelor of Engineering in Robotics Engineering' }],
    ['hk-engineering-cuhk', { 'biomedical-engineering': 'Biomedical Engineering', 'computer-engineering': 'Computer Engineering', electrical: 'Electronic Engineering', energy: 'Energy and Environmental Engineering', mechanical: 'Mechanical and Automation Engineering' }],
    ['ca-business-ubc', { accounting: 'Accounting', entrepreneurship: 'Entrepreneurship', finance: 'Finance', 'human-resources': 'Organizational Behaviour and Human Resources', 'information-systems': 'Business Technology Management', marketing: 'Marketing', 'real-estate': 'Real Estate', 'supply-chain': 'Global Supply Chain and Logistics Management' }],
    ['ca-business-concordia', { accounting: 'Accountancy', finance: 'Finance', 'human-resources': 'Human Resource Management', 'information-systems': 'Business Technology Management', marketing: 'Marketing', 'supply-chain': 'Supply Chain Operations Management' }],
    ['ca-cs-ubc', { ai: 'Artificial Intelligence (AI) Option', 'software-engineering': 'Options include Software Engineering' }],
    ['us-maths-ucla', { actuarial: 'Financial Actuarial Mathematics', 'data-science': 'Data Theory' }],
    // Named in the course title Altiora already holds.
    ['sg-sciences-nus', { chemistry: 'Science (Chemistry/Physics major)', physics: 'Science (Chemistry/Physics major)' }],
    ['hk-sciences-hkust', { chemistry: 'Science (Physics/Chemistry)', physics: 'Science (Physics/Chemistry)' }],
    ['uk-maths-manchester', { statistics: 'Probability & Statistics' }],
    ['ca-maths-toronto', { statistics: 'probability/statistics' }],
  ];
  const _by = new Map();
  function courses(i, all) {
    if (!_by.has(i.id)) {
      const own = all.filter(c => home(c) === i.id), joint = all.filter(c => (JOINT[c.id] ?? '').split(' ').includes(i.id)), ids = INSIDE.filter(([, f]) => f[i.id]).map(([id]) => id);
      const two = c => JOINT[c.id] && home(c) !== 'ppe';
      _by.set(i.id, { own: [...own, ...joint], alone: own.filter(c => !two(c)), joint: [...own.filter(two), ...joint], inside: all.filter(c => ids.includes(c.id)) });
    }
    return _by.get(i.id);
  }
  const every = (i, all) => { const k = courses(i, all); return [...k.own, ...k.inside.filter(c => !k.own.includes(c))]; };

  /* ─── What to show first ───
   * Relevance only: the fields a student would expect from an interest come first, in LEAD's order, and one that two
   * interests share gains. Nothing is moved up or down to spread the list. School subjects settle near ties.
   * rank() keeps every field that matches, and the full list is always there to browse or search. */
  function rank(likes, subjects) {
    return list.map(i => {
      const strong = i.strong.filter(k => likes.includes(k)), also = i.also.filter(k => likes.includes(k)), uses = shared(i, subjects), first = i.school[0] && uses.includes(SUBJECTS[i.school[0]][0]);
      const lead = likes.filter(l => LEAD[l].split(' ').includes(i.id)), points = l => (lead.includes(l) ? 10 - LEAD[l].split(' ').indexOf(i.id) : strong.includes(l) ? 3 : also.includes(l) ? 1.5 : 0);
      const both = new Set([...strong, ...lead]).size, score = likes.length ? likes.reduce((k, l) => k + points(l), 0) + (both > 1 ? 3 : 0) + Math.min(uses.length, 3) * 0.4 : (first ? 4 : 0) + uses.length * 1.2 - (i.school[1] && !uses.includes(SUBJECTS[i.school[1]][0]) ? 2 : 0) + (EXPECTED[i.id] ?? 0) * 0.3;
      return { i, strong, also, liked: [...new Set([...strong, ...also, ...lead])], near: both > 0, both, uses, score: score - (i.parent ? 0.6 : 0) };
    }).filter(x => (likes.length ? x.liked.length : x.uses.length)).sort((a, b) => b.score - a.score);
  }
  // The strongest matches. Then, apart and labelled, fields that join two interests or sit in an area the first list doesn't reach.
  function pick(ranked, k = 6, m = 3) {
    const top = ranked.filter(x => x.near || !x.liked.length).slice(0, k), areas2 = new Set(top.map(x => x.i.area)), wider = [], used = new Set();
    const left = ranked.filter(x => !top.includes(x) && (x.liked.length > 1 || !areas2.has(x.i.area))).sort((a, b) => (b.liked.length > 1) - (a.liked.length > 1) || b.score - a.score);
    for (const x of left) if (wider.length < m && !used.has(x.i.area)) { wider.push(x); used.add(x.i.area); }
    return { top, wider, rest: ranked.filter(x => !top.includes(x) && !wider.includes(x)) };
  }
  // Searching by name: the field itself, then anything whose name or description uses the word.
  const find = q => { const w = q.toLowerCase().split(/\s+/)
    .filter(x => x.length > 1).map(x => (x.length > 4 ? x.replace(/s$/, '') : x)); if (!w.length) return []; const hit = (t, x) => t.toLowerCase().split(/[^a-z]+/).some(y => y.startsWith(x)); return list.filter(i => w.every(x => hit(`${i.name} ${i.uk}`, x))).concat(q.length > 4 ? list.filter(i => !w.every(x => hit(`${i.name} ${i.uk}`, x)) && w.every(x => hit(i.line, x))) : []); };

  /* ─── Official searches ─── */
  const searches = i => [['UK', 'Discover Uni', `https://discoveruni.gov.uk/course-finder/results/?query=${encodeURIComponent(UK_WORD[i.id] ?? i.uk)}`], ...(LATER[i.id] ? [] : [['US', 'College Navigator', `https://nces.ed.gov/collegenavigator/?s=all&l=93&p=${i.cip.join('+')}`]])];
  const FINDERS = [['UK', 'UCAS', 'https://www.ucas.com/'], ['US', 'BigFuture', 'https://bigfuture.collegeboard.org/'], ['Ireland', 'CAO', 'https://www.cao.ie/'], ['Hong Kong', 'JUPAS', 'https://www.jupas.edu.hk/']];
  return { LIKES, SUBJECTS, INSIDE, JOINT, FINDERS, areas, list, byId, areaOf, under, home, LEAD, STUDY, courses, every, school, shared, used: l => l.filter(x => list.some(i => shared(i, [x]).length)), rank, pick, find, searches };
})();
  if (typeof module !== 'undefined' && module.exports) module.exports = AltioraFields;
  else root.AltioraFields = AltioraFields;
}(typeof self !== 'undefined' ? self : globalThis));
