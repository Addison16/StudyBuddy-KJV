// Sorting years locate approximate periods on the timeline. Readers see the more precise date label.
// A branch can have one historical setting and other connections. Events sit alongside the tree
// so, for example, an imperial edict never becomes an ancestor of a church.
export const sources = {
  ignatius: ['Ignatius · Smyrnaeans 8', 'https://www.ewtn.com/catholicism/library/epistle-to-the-smyrnaeans-9075'],
  meaning: ['Catholic Encyclopedia · Catholic', 'https://www.newadvent.org/cathen/03449a.htm'],
  milan: ['Fordham · Toleration and Milan', 'https://sourcebooks.web.fordham.edu/source/edict-milan.asp'],
  nicsource: ['Orthodox Church in America · Nicaea', 'https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/fourth-century/the-first-ecumenical-council'],
  thero: ['Cambridge · Theodosius and imperial law', 'https://www.cambridge.org/core/journals/studies-in-church-history/article/abs/imperial-law-or-councils-of-the-church-theodosius-i-and-the-imposition-of-doctrinal-uniformity/27C5C9FDF4D4B9D020FF10DDBDABFD5F'],
  constan: ['Orthodox Church in America · Constantinople', 'https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/fourth-century/the-second-ecumenical-council'],
  nic: ['World Council of Churches · The creed', 'https://oikoumene.org/events/nicaea-2025'],
  assyr: ['Dictionary of the Ecumenical Movement · Assyrian Church', 'https://www.oikoumene.org/sites/default/files/2022-11/Dictionary%20of%20the%20Ecumenical%20Movement_Web.pdf#page=94'],
  heresy: ['Christian History · Early councils', 'https://christianhistoryinstitute.org/magazine/article/heresy-in-the-early-church-timeline'],
  church: ['Orthodox Church in America · Chalcedon', 'https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/fifth-century/the-fourth-ecumenical-council'],
  orn: ['World Council of Churches · Oriental Orthodox', 'https://www.oikoumene.org/church-families/orthodox-churches-oriental'],
  ethiop: ['World Council of Churches · Ethiopia', 'https://www.oikoumene.org/news/jubilation-after-ethiopian-orthodox-tewahedo-churchs-27-year-old-schism-is-healed'],
  rc: ['World Council of Churches · Roman Catholicism', 'https://www.oikoumene.org/church-families/the-roman-catholic-church'],
  other: ['World Council of Churches · Eastern Orthodox', 'https://oikoumene.org/church-families/orthodox-churches-eastern'],
  easttimeline: ['Christian History · Eastern churches', 'https://christianhistoryinstitute.org/magazine/article/eastern-orthodoxy-to-1453-timeline'],
  greek: ['Orthodox Church in America · The Great Schism', 'https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/eleventh-century/the-great-schism'],
  crusade: ['Orthodox Church in America · Fourth Crusade', 'https://www.oca.org/orthodoxy/the-orthodox-faith/church-history/thirteenth-century/the-fourth-crusade'],
  papa: ['Joint Catholic–Orthodox declaration', 'https://www.vatican.va/content/paul-vi/en/speeches/1965/documents/hf_p-vi_spe_19651207_common-declaration.html'],
  ukr: ['CNEWA · Union of Brest', 'https://cnewa.org/magazine/profiles-33349/'],
  wald: ['World Council of Churches · Waldensians', 'https://oikoumene.org/id/node/15726'],
  hussite1: ['Moravian Church · Origins', 'https://www.moravian.org/wp-content/uploads/sites/6/2018/08/2016-Book-of-Order-COUF-revision.pdf#page=5'],
  german: ['Library of Congress · 95 Theses', 'https://www.loc.gov/item/2021667736/'],
  theo: ['Augsburg Confession, article IV', 'https://bookofconcord.org/augsburg-confession/of-justification/'],
  luther: ['Lutheran Church–Missouri Synod · Augsburg', 'https://www.lcms.org/resources/post/the-presentation-of-the-augsburg-confession'],
  swiss: ['Christian History · Zwingli', 'https://christianhistoryinstitute.org/magazine/article/zwingli-timeline'],
  johnc: ['Christian History · Calvin', 'https://christianhistoryinstitute.org/magazine/article/john-calvin-timeline/'],
  swiss1: ['Christian History · Anabaptists', 'https://christianhistoryinstitute.org/magazine/article/anabaptists-timeline'],
  anab: ['Mennonite Church USA', 'https://mennoniteusa.org/who-are-mennonites/faq-about-mennonites/'],
  amish: ['Elizabethtown College · Amish Studies', 'https://groups.etown.edu/amishstudies/religion/mennonites/'],
  angl1: ['UK Parliament · The English Reformation', 'https://www.parliament.uk/about/living-heritage/transformingsociety/private-lives/religion/key-dates1/key-dates/'],
  kingjim: ['Library of Congress · 1611 Bible', 'https://www.loc.gov/exhibits/bibles/interactives/more/other12.html'],
  scot: ['Church of Scotland', 'https://www.churchofscotland.org.uk/about-us/our-faith/history'],
  dutch: ['Reformed Church in America', 'https://www.rca.org/about/history/'],
  cathref: ['Christian History · Trent', 'https://christianhistoryinstitute.org/magazine/article/council-of-trent-begins'],
  morep: ['The Episcopal Church', 'https://www.episcopalchurch.org/who-we-are/our-history/timeline-of-the-episcopal-church/'],
  cong: ['Congregational Library and Archives', 'https://congregationallibrary.org/congregational-christian-tradition'],
  united: ['United Church of Christ', 'https://www.ucc.org/domestic-policy/ourfaithourvote_about/about-us_what-is-the-united-church-of/'],
  sepa2: ['American Baptist Churches USA', 'https://www.abc-usa.org/our-history'],
  two1: ['Christian History · Early Baptists', 'https://christianhistoryinstitute.org/magazine/article/did-you-know-baptists-in-america'],
  baptist2: ['Pew Research Center · Southern Baptists', 'https://www.pewresearch.org/short-reads/2019/06/07/7-facts-about-southern-baptists/'],
  baptist: ['Association of Religion Data Archives · National Baptists', 'https://www.thearda.com/us-religion/history/timelines/entry/?eid=23&etype=1'],
  friends: ['Quaker.org · George Fox', 'https://quaker.org/george-fox/'],
  brethren: ['Church of the Brethren', 'https://www.brethren.org/about/history/'],
  method: ['The United Methodist Church', 'https://www.umc.org/en/content/united-methodists-at-a-glance'],
  angmet: ['Methodist Church in Britain', 'https://www.methodist.org.uk/about/history/'],
  ame: ['African Methodist Episcopal Church', 'https://www.ame-church.com/news/founders-day-message-litany-2017/'],
  holy3: ['World Council of Churches · Holiness', 'https://www.oikoumene.org/church-families/holiness-churches'],
  holiness: ['Church of the Nazarene', 'https://nazarene.org/our-history/'],
  firstv: ['Library of Congress · Great Awakening', 'https://www.loc.gov/exhibits/religion/rel02.html'],
  revive: ['Library of Congress · Revival meetings', 'https://www.loc.gov/exhibits/religion/rel07.html'],
  rest: ['Christian Church (Disciples of Christ)', 'https://disciples.org/our-identity/history-of-the-disciples/'],
  firsters: ['Disciples of Christ · Union and name', 'https://cdn.ga.disciples.org/wp-content/uploads/2019/03/18224107/GA-1922-Full-Communion-with-United-Church-of-Canada.pdf#page=6'],
  saints: ['Latter-day Saints · Organization', 'https://www.churchofjesuschrist.org/study/history/topics/founding-meeting-of-the-church-of-christ?lang=eng'],
  latter: ['Latter-day Saints · Godhead', 'https://www.churchofjesuschrist.org/study/manual/gospel-topics/godhead?lang=eng'],
  advent: ['Seventh-day Adventists · Sabbath history', 'https://adventist.org/beliefs/bible/sabbath/the-sabbath-throughout-history-and-at-the-end-times'],
  wit: ['Jehovah’s Witnesses · Modern history', 'https://www.jw.org/en/library/brochures/Jehovahs-Witnesses-Who-Are-They-What-Do-They-Believe/Their-Modern-Development-and-Growth/'],
  jwe1: ['Jehovah’s Witnesses · John 1:1', 'https://www.jw.org/en/bible-teachings/bible-verses/john-1-1'],
  char: ['World Council of Churches · Pentecostal churches', 'https://oikoumene.org/church-families/pentecostal-churches'],
  pent: ['Assemblies of God · Azusa Street', 'https://ag.org/home/About/About-the-AG/History'],
  cogic: ['Church of God in Christ', 'https://www.cogic.org/about-us/'],
  newpent: ['Dictionary of the Ecumenical Movement · Charismatic movement', 'https://www.oikoumene.org/sites/default/files/2022-11/Dictionary%20of%20the%20Ecumenical%20Movement_Web.pdf#page=189'],
  indie2: ['Pew Research Center · Religious Landscape Study', 'https://www.pewresearch.org/religion/2025/02/26/decline-of-christianity-in-the-us-has-slowed-may-have-leveled-off/'],
  discipline: ['Elizabethtown College · Amish origins', 'https://groups.etown.edu/amishstudies/religion/amish-origins/'],
  wst: ['American Waldensian Society', 'https://www.waldensian.org/history/encounters-with-the-reformation-in-the-1530s/'],
  particular: ['Christian History · Baptist beginnings', 'https://christianhistoryinstitute.org/magazine/article/to-walk-in-all-his-ways'],
  separate: ['Founders Ministries · The atonement', 'https://founders.org/articles/fuller-and-the-atonement-part-4-limited-atonement-and-free-offer/'],
  miller: ['Encyclopedia of Seventh-day Adventists · Millerites', 'https://encyclopedia.adventist.org/article?id=C9SQ'],
  wendell: ['Watch Tower · Russell and Adventist teachers', 'https://wol.jw.org/en/wol/d/r1/lp-e/1101993006?p=doc&q=Bible'],
  afr: ['World Council of Churches · African Instituted Churches', 'https://oikoumene.org/church-families/african-instituted-churches'],
  africa: ['World Council of Churches · Simon Kimbangu', 'https://www.oikoumene.org/sites/default/files/2025-11/Emilio%20Castro%20a%20Legacy%20Web.pdf#page=194'],
  unye: ['United Pentecostal Church International', 'https://upci.org/wp-content/uploads/2022/12/Racial_and_Ethnic_Affirmation-with-Addendum.pdf#page=6'],
  asia: ['Anglican Communion · South India', 'https://www.anglicancommunion.org/province/south-india/?Idind=499&view=alpha'],
  acts: ['Association of Religion Data Archives · Second Great Awakening', 'https://www.thearda.com/us-religion/history/timelines/entry/?eid=5&etype=3'],
} as const;

export type ChurchEntry = {
  id: string;
  name: string;
  year: number;
  date?: string;
  kind: string;
  from?: string;
  eventOf?: string;
  related?: string[];
  text: string;
  refs: string[];
  sources: (keyof typeof sources)[];
  aliases?: string;
};

export const churchEntries: ChurchEntry[] = [
  {
    id: 'apostles', name: 'Jesus and the apostles', year: 30, date: 'First century AD', kind: 'New Testament',
    text: 'Jesus spoke of building his church. At Pentecost in Jerusalem, Peter preached the risen Christ. Those who received the word were baptized and continued in the apostles’ teaching, fellowship, breaking of bread and prayers. Paul later reminded Corinth of the gospel he had received and preached.',
    refs: ['Matthew 16:15-18', 'Acts 2:32-42', '1 Corinthians 15:1-8'], sources: [], aliases: 'early church original Christianity Christian Jerusalem Pentecost',
  },
  {
    id: 'antioch', name: 'The Way and the name Christian', year: 44, date: 'First century AD', kind: 'New Testament', eventOf: 'apostles',
    text: 'Acts describes followers of Jesus as people of “this way.” Barnabas brought Saul to Antioch, where they taught together for a year. Acts 11:26 says, “And the disciples were called Christians first in Antioch.” These names describe believers before the later denominational labels.',
    refs: ['Acts 9:1-2', 'Acts 11:19-26', 'Acts 24:14'], sources: [],
  },
  {
    id: 'jerusalem', name: 'Must Gentile believers be circumcised?', year: 49, date: 'First century AD', kind: 'New Testament', eventOf: 'apostles',
    text: 'Some teachers insisted that Gentiles had to be circumcised to be saved. At Jerusalem, Peter appealed to the grace of the Lord Jesus. The apostles and elders sent a letter to Gentile believers with their decision. The churches faced real disagreements from the beginning.',
    refs: ['Acts 15:1-11', 'Acts 15:22-29'], sources: [],
  },
  {
    id: 'rome', name: 'Christians in Rome', year: 57, date: 'First century AD', kind: 'New Testament', eventOf: 'apostles', related: ['catholic'],
    text: 'Paul addressed believers already living in Rome and greeted a church meeting in a home. That gives us a biblical starting point for Christianity in Rome. The later question of how much authority Rome’s bishop held over other churches needs its own history.',
    refs: ['Romans 1:7-13', 'Romans 16:3-5'], sources: [],
  },
  {
    id: 'ignatius', name: 'An early use of “catholic”', year: 110, date: 'Early second century AD', kind: 'Church vocabulary', eventOf: 'apostles',
    text: 'In chapter 8 of his letter to the church in Smyrna, Ignatius of Antioch used the expression “catholic church.” The Greek word carries the sense of universal or whole. Applying today’s denominational boundaries to that letter would put a much later dispute into an early text.',
    refs: ['Ephesians 4:1-6'], sources: ['ignatius', 'meaning'],
  },
  {
    id: 'milan', name: 'Religious freedom under Constantine and Licinius', year: 313, kind: 'Imperial policy', eventOf: 'apostles',
    text: 'After an earlier toleration decree in 311, the agreement known as the Edict of Milan allowed Christians and others to worship freely and provided for the return of confiscated Christian property. The question here was how rulers treated believers.',
    refs: ['1 Timothy 2:1-4'], sources: ['milan'],
  },
  {
    id: 'nicaea', name: 'Nicaea and the identity of Jesus', year: 325, kind: 'Council', eventOf: 'apostles', related: ['constantinople', 'witnesses'],
    text: 'Arius taught that the Son had a beginning. The bishops at Nicaea rejected that teaching and confessed the Son as begotten, uncreated and of one substance with the Father. Read John’s account of the Word and ask which side of the distinction between Creator and creation he puts Jesus on.',
    refs: ['John 1:1-3', 'John 1:14', 'Colossians 1:15-17'], sources: ['nicsource', 'nic'], aliases: 'Arianism Trinity Nicene Nicea',
  },
  {
    id: 'thessalonica', name: 'What changed in AD 380?', year: 380, kind: 'Imperial policy', eventOf: 'apostles', related: ['rome', 'ignatius', 'nicaea', 'schism'],
    text: 'On February 27, Theodosius I issued the Edict of Thessalonica to the people of Constantinople. It prescribed belief in the equal divinity of Father, Son and Holy Spirit and pointed to the bishops of Rome and Alexandria as examples. This gave imperial backing to Nicene faith. Both the church in Rome and the word “catholic” already existed.',
    refs: ['Romans 1:7', 'Matthew 28:19'], sources: ['thero'], aliases: 'Roman Catholicism state religion Cunctos populos',
  },
  {
    id: 'constantinople', name: 'Constantinople and the Holy Ghost', year: 381, kind: 'Council', eventOf: 'apostles',
    text: 'Bishops reaffirmed the teaching of Nicaea and upheld the deity of the Holy Spirit. The fuller creed associated with this council is what many churches recite today as the Nicene Creed.',
    refs: ['Acts 5:3-4', 'John 15:26'], sources: ['constan', 'nic'], aliases: 'Trinity',
  },
  {
    id: 'east', name: 'Church of the East', year: 424, date: 'AD 410–424', kind: 'Self-government', from: 'apostles', related: ['ephesus'],
    text: 'Christians in the Persian Empire organized under a chief bishop in 410. In 424 their bishops ruled out appeals to church authorities farther west. Their separate administration came before the dispute over Nestorius at Ephesus. The Assyrian Church of the East continues this ancient tradition.',
    refs: ['Acts 2:8-11', 'Acts 14:23'], sources: ['assyr'], aliases: 'East Syriac Mesopotamia Persia',
  },
  {
    id: 'ephesus', name: 'Ephesus and the title given to Mary', year: 431, kind: 'Council', eventOf: 'apostles', related: ['east'],
    text: 'The council condemned Nestorius and defended the title Theotokos, often translated “God-bearer.” At issue was the identity of the child Mary bore. Could Christians speak of the one born of Mary as the very Word who became flesh?',
    refs: ['Luke 1:35-43', 'John 1:14'], sources: ['heresy', 'assyr'],
  },
  {
    id: 'chalcedon', name: 'Chalcedon and the two natures of Christ', year: 451, kind: 'Council', eventOf: 'apostles', related: ['oriental'],
    text: 'Chalcedon described one and the same Christ in two natures, human and divine. Christians who rejected its wording feared it divided Christ. The disagreement over how to express his unity developed into a lasting break in communion.',
    refs: ['Philippians 2:5-11', 'Hebrews 2:14-18'], sources: ['church', 'orn'],
  },
  {
    id: 'oriental', name: 'Oriental Orthodox churches', year: 451, date: 'From AD 451', kind: 'Gradual separation', from: 'apostles', related: ['chalcedon', 'orthodox'],
    text: 'Coptic, Armenian, Syriac, Ethiopian, Eritrean and Indian Orthodox churches belong to this family. They confess Christ as fully divine and fully human and follow Cyril of Alexandria’s way of speaking of the one incarnate Word. Their differences with churches that accepted Chalcedon predate the dispute between Rome and Constantinople.',
    refs: ['John 1:1-14', 'Colossians 2:9'], sources: ['orn'], aliases: 'Miaphysite Armenia Copts Ethiopia Malankara',
  },
  {
    id: 'rus', name: 'The baptism of Kyivan Rus’', year: 988, kind: 'Mission', eventOf: 'apostles', related: ['orthodox'],
    text: 'Prince Vladimir of Kyiv embraced Christianity. The spread of Byzantine Christianity among the peoples of Rus’ helps explain the later Eastern Orthodox traditions of the region. This occurred before the confrontation of 1054.',
    refs: ['Matthew 28:18-20'], sources: ['easttimeline'], aliases: 'Kiev Russia Ukraine Volodymyr',
  },
  {
    id: 'schism', name: 'The East–West Schism', year: 1054, kind: 'Break in communion', eventOf: 'apostles', related: ['catholic', 'orthodox', 'crusade', 'declaration'],
    text: 'Papal representatives and the patriarch’s synod in Constantinople exchanged censures aimed at particular people. Tensions included the pope’s authority and the Western addition of “and the Son” (Filioque) to the creed’s account of the Spirit’s procession. The separation widened over centuries. Both sides trace their roots to the apostles.',
    refs: ['John 15:26', 'John 17:20-23'], sources: ['greek', 'papa'], aliases: 'Great Schism Roman Catholic Eastern Orthodox',
  },
  {
    id: 'orthodox', name: 'Eastern Orthodox churches', year: 1054, date: 'AD 1054 landmark', kind: 'Eastern tradition', from: 'apostles', related: ['schism', 'rus', 'oriental', 'crusade', 'declaration'],
    text: 'Constantinople, Alexandria, Antioch and Jerusalem are ancient centers of this communion, which also includes Greek, Russian and other self-governing churches. The Orthodox see bishops acting together in council and reject a single bishop’s universal jurisdiction. They accept Chalcedon. The churches on this branch existed long before 1054.',
    refs: ['Acts 15:6-22', '1 Peter 5:1-4'], sources: ['other', 'greek', 'church'], aliases: 'Byzantine Greek Orthodox',
  },
  {
    id: 'catholic', name: 'Roman Catholic Church', year: 1054, date: 'AD 1054 landmark', kind: 'Western tradition', from: 'apostles', related: ['rome', 'ignatius', 'thessalonica', 'schism', 'declaration'],
    text: 'Catholics understand the bishop of Rome, the pope, to succeed Peter in a ministry of unity and authority for the whole church. Read Jesus’ words to Peter alongside Peter’s instruction to fellow elders. Rome’s ancient church, medieval Western Christianity and the modern Catholic communion span many centuries. The year 1054 marks a rupture with the East.',
    refs: ['Matthew 16:15-19', 'John 21:15-17', '1 Peter 5:1-4'], sources: ['rc', 'papa'], aliases: 'Roman Catholicism papacy Latin West pope',
  },
  {
    id: 'waldensian', name: 'Waldensians', year: 1179, kind: 'Medieval reform', from: 'catholic', related: ['reformed'],
    text: 'Valdes, a merchant in Lyon, gave up wealth and took the gospel to ordinary people. His followers sought approval in Rome in 1179. Conflict over their right to preach led to separation. Centuries later the movement joined the Reformed tradition.',
    refs: ['Luke 18:18-27', 'Acts 8:4'], sources: ['wald', 'wst'], aliases: 'Peter Waldo',
  },
  {
    id: 'crusade', name: 'The sack of Constantinople', year: 1204, kind: 'Fourth Crusade', eventOf: 'orthodox', related: ['schism', 'catholic'],
    text: 'Crusaders from the West captured Constantinople, plundered churches and installed a Latin hierarchy. For many Eastern Christians, this attack by other Christians made the breach with the West much harder to heal.',
    refs: ['Romans 12:17-21'], sources: ['crusade'],
  },
  {
    id: 'moravian', name: 'Unity of the Brethren (Moravians)', year: 1457, kind: 'Medieval reform', from: 'catholic',
    text: 'The preaching and reform associated with Jan Hus inspired believers in Bohemia. A community at Kunvald began the Unity of the Brethren, later known as the Moravian Church. It began sixty years before Luther’s theses.',
    refs: ['Acts 2:42-47'], sources: ['hussite1'], aliases: 'Hussites Unitas Fratrum John Hus',
  },
  {
    id: 'reformation', name: 'Protestant Reformation', year: 1517, kind: 'Reform movements', from: 'catholic', related: ['trent'],
    text: 'Martin Luther’s 95 Theses challenged the preaching and sale of indulgences. An argument over repentance and forgiveness grew into wider disputes over church authority, Scripture and justification. Reformers in Germany, Switzerland and England took different paths. The word Protestant covers several families.',
    refs: ['Romans 1:16-17', 'Romans 3:23-28', '2 Timothy 3:15-17'], sources: ['german', 'swiss', 'cathref'], aliases: 'Wittenberg ninety five theses',
  },
  {
    id: 'reformed', name: 'Swiss Reformed churches', year: 1519, date: 'AD 1519–1536', kind: 'Reform', from: 'reformation', related: ['anabaptist', 'waldensian'],
    text: 'Huldrych Zwingli preached reform in Zürich. The city debated how Scripture should shape worship. In 1536 John Calvin published the first edition of his Institutes and began work in Geneva. Reformed churches grew in several countries, with differences over worship, the Lord’s Supper and church government.',
    refs: ['1 Corinthians 11:23-29', 'Acts 14:23'], sources: ['swiss', 'johnc'], aliases: 'Calvinism Calvinist continental Reformed',
  },
  {
    id: 'anabaptist', name: 'Anabaptists', year: 1525, kind: 'Radical Reformation', from: 'reformation', related: ['reformed', 'baptist'],
    text: 'In Zürich, reformers disagreed over whether to baptize infants. A group baptized one another after personal professions of faith. Opponents called this rebaptism. The believers understood it as their first true baptism. Anabaptists and later English Baptists have distinct histories.',
    refs: ['Acts 2:38-41', 'Acts 8:35-38'], sources: ['swiss1', 'anab'],
  },
  {
    id: 'lutheran', name: 'Lutheran churches', year: 1530, date: 'AD 1530 · Augsburg', kind: 'Confession of faith', from: 'reformation', related: ['trent'],
    text: 'Luther’s reform in Germany took public shape in the Augsburg Confession. Article IV teaches that sinners are justified freely for Christ’s sake through faith. Compare Paul on the gift of salvation with James on the works that show living faith. The controversy began before this confession was presented.',
    refs: ['Romans 4:1-8', 'Ephesians 2:8-10', 'James 2:14-18'], sources: ['luther', 'theo'], aliases: 'Martin Luther Philip Melanchthon',
  },
  {
    id: 'anglican', name: 'Church of England and Anglicans', year: 1534, date: 'AD 1534–1559', kind: 'English Reformation', from: 'reformation',
    text: 'Parliament placed the Church of England under Henry VIII’s supremacy in 1534. Mary I restored communion with Rome. Under Elizabeth I, the 1559 settlement renewed royal governance and required a revised prayer book. The wider Anglican family grew over time.',
    refs: ['Matthew 22:17-21', 'Acts 5:27-29'], sources: ['angl1'], aliases: 'Anglicanism Episcopal Tudor',
  },
  {
    id: 'mennonite', name: 'Mennonites', year: 1536, kind: 'Anabaptist leadership', from: 'anabaptist',
    text: 'Menno Simons left the Catholic priesthood and became a leader among Anabaptists in the Netherlands. Believers associated with his ministry became known as Mennonites. Believers’ baptism, discipleship and peacemaking became hallmarks of the tradition.',
    refs: ['Matthew 5:38-48', 'Romans 12:18'], sources: ['swiss1', 'anab'],
  },
  {
    id: 'trent', name: 'Catholic reform at Trent', year: 1545, date: 'AD 1545–1563', kind: 'Council', eventOf: 'catholic', related: ['reformation', 'lutheran'],
    text: 'Catholic bishops addressed abuses and clarified Catholic teaching in response to Protestant challenges. They affirmed the necessity of grace and rejected the reformers’ formulation of justification by faith alone. Compare the two accounts of grace, faith and obedience with Paul and James.',
    refs: ['Romans 3:24-28', 'Ephesians 2:8-10', 'James 2:17-24'], sources: ['cathref', 'theo'], aliases: 'Counter Reformation',
  },
  {
    id: 'presbyterian', name: 'Presbyterians and the Church of Scotland', year: 1560, kind: 'Scottish Reformation', from: 'reformed',
    text: 'John Knox and five colleagues presented a Reformed confession to the Scottish Parliament in 1560. Scotland’s path to government by elders and councils took longer and included repeated disputes over the role of bishops. Presbyterian comes from a word for elder.',
    refs: ['Acts 14:23', 'Titus 1:5-9'], sources: ['scot'], aliases: 'Kirk Scots',
  },
  {
    id: 'brest', name: 'Ukrainian Greek Catholic Church', year: 1596, kind: 'Union of Brest', from: 'catholic', related: ['orthodox'],
    text: 'A group of Orthodox bishops in the Polish–Lithuanian Commonwealth entered communion with Rome while keeping Byzantine worship. Others remained Orthodox. This example shows why “Eastern” and “Orthodox” are different questions. Eastern Catholic churches have several histories.',
    refs: ['1 Corinthians 12:12-20'], sources: ['ukr'], aliases: 'Eastern Catholic Byzantine Catholics',
  },
  {
    id: 'dissent', name: 'English Puritans and Separatists', year: 1600, date: 'Late 1500s to early 1600s', kind: 'English dissent', from: 'anglican',
    text: 'Puritans wanted further reform of the Church of England. Some stayed and pressed for change. Separatists gathered churches outside the established church. Should the state, a bishop or the local congregation decide who belongs and how the church worships?',
    refs: ['Acts 2:41-42', 'Matthew 18:15-20'], sources: ['cong', 'two1'], aliases: 'Independents nonconformists',
  },
  {
    id: 'baptist', name: 'Baptists', year: 1609, date: 'AD 1609–1612', kind: 'Gathered churches', from: 'dissent', related: ['anabaptist'],
    text: 'English exiles led by John Smyth gathered in Amsterdam and embraced baptism on profession of faith. Thomas Helwys returned to England and established a Baptist congregation in London in 1612. Baptists later organized associations and conventions while generally retaining local church government.',
    refs: ['Acts 8:35-38', 'Acts 18:8', 'Romans 6:3-4'], sources: ['sepa2', 'two1'], aliases: 'believers baptism Baptist churches',
  },
  {
    id: 'kjv', name: 'The King James Bible appears in print', year: 1611, kind: 'Bible translation', eventOf: 'anglican',
    text: 'English scholars produced the translation commissioned under James I, also called the Authorized Version. Christians across many denominations came to use it. Its publication date belongs to the history of the English Bible. The New Testament describes the church many centuries earlier.',
    refs: ['Acts 2:41-42', '2 Timothy 3:15-17'], sources: ['kingjim'], aliases: 'KJV KJB',
  },
  {
    id: 'congregational', name: 'Congregational churches', year: 1620, date: 'AD 1620 · Plymouth', kind: 'Local government', from: 'dissent',
    text: 'The Pilgrims at Plymouth were English Separatists. Other Puritans also built locally governed churches in New England. Each congregation could receive members and choose ministers while cooperating with other churches. Plymouth marks a crossing of the Atlantic, one chapter in a longer story.',
    refs: ['Acts 6:1-6', '1 Corinthians 5:4-5'], sources: ['cong'], aliases: 'Congregationalists',
  },
  {
    id: 'dutch', name: 'Dutch Reformed churches in America', year: 1628, kind: 'Migration', from: 'reformed',
    text: 'A small Dutch congregation celebrated the Lord’s Supper in a mill loft in New Amsterdam, now New York. The Reformed Church in America dates its beginnings to this gathering. Its European roots stretch back to the Reformation.',
    refs: ['1 Corinthians 10:16-17'], sources: ['dutch'], aliases: 'RCA Netherlands',
  },
  {
    id: 'baptist-debate', name: 'General and Particular Baptists', year: 1640, date: '1600s', kind: 'Doctrinal debate', eventOf: 'baptist', related: ['reformed'],
    text: 'Both groups practiced believers’ baptism. General Baptists held that Christ died for all. Particular Baptists held that his death secured redemption specifically for the elect. Read the passages together and consider whom each writer addresses.',
    refs: ['1 Timothy 2:3-6', 'John 10:11-16', 'Ephesians 1:3-7'], sources: ['sepa2', 'particular', 'separate'], aliases: 'Arminian Calvinist free will atonement',
  },
  {
    id: 'friends', name: 'Religious Society of Friends (Quakers)', year: 1652, kind: 'English dissent', from: 'reformation',
    text: 'George Fox’s preaching journeys in England gathered communities of Friends. His experience at Pendle Hill in 1652 became a landmark in their story. Friends emphasized the immediate leading of Christ and developed a testimony against war.',
    refs: ['John 1:9', 'Matthew 5:9', '1 Thessalonians 5:19-21'], sources: ['friends'],
  },
  {
    id: 'amish', name: 'Amish', year: 1693, kind: 'Separation', from: 'mennonite',
    text: 'A dispute associated with Jakob Ammann divided Swiss and South German Anabaptists. A major issue was how strictly to avoid fellowship with people under church discipline. Amish and Mennonites share older Anabaptist roots.',
    refs: ['1 Corinthians 5:11-13', '2 Corinthians 2:6-8'], sources: ['amish', 'discipline'], aliases: 'Jacob Amman',
  },
  {
    id: 'brethren', name: 'Church of the Brethren', year: 1708, kind: 'New fellowship', from: 'reformation', related: ['anabaptist'],
    text: 'Pietism and Anabaptism both shaped a group of eight believers in Schwarzenau, Germany. They baptized one another in the Eder River even though the law forbade a second baptism. This Brethren family has a different origin from the Moravians.',
    refs: ['Acts 2:38-42'], sources: ['brethren'], aliases: 'German Baptist Brethren',
  },
  {
    id: 'methodist', name: 'Methodists', year: 1730, date: '1730s onward', kind: 'Revival', from: 'anglican',
    text: 'Anglican priest John Wesley, his brother Charles and fellow workers encouraged disciplined prayer, Bible reading and practical holiness. The renewal spread through preaching and small societies. In the United States, Methodists organized the Methodist Episcopal Church in 1784.',
    refs: ['Hebrews 10:23-25', 'James 1:22-27'], sources: ['angmet', 'method'], aliases: 'Wesleyan Methodism',
  },
  {
    id: 'awakening', name: 'The Great Awakening', year: 1740, date: '1730s–1740s', kind: 'Revival', eventOf: 'reformation', related: ['methodist', 'baptist', 'presbyterian'],
    text: 'Preachers such as George Whitefield called hearers across the Atlantic world to personal conversion. Supporters and critics disagreed about the place of emotion and traveling preachers. The revival crossed denominational lines.',
    refs: ['John 3:3-8', '1 John 4:1'], sources: ['firstv'],
  },
  {
    id: 'episcopal', name: 'The Episcopal Church in the United States', year: 1784, date: 'AD 1784–1789', kind: 'Self-government', from: 'anglican',
    text: 'After American independence, Anglicans needed bishops without requiring an oath of loyalty to the British monarch. Scottish bishops consecrated Samuel Seabury in 1784. William White became the first presiding bishop in 1789.',
    refs: ['1 Timothy 3:1-7'], sources: ['morep'], aliases: 'Episcopalian',
  },
  {
    id: 'america', name: 'Revival and restoration in America', year: 1800, date: '1800s', kind: 'Historical setting', from: 'reformation',
    text: 'Around 1800, camp meetings such as Cane Ridge in Kentucky brought together people from different churches. Some wanted to unite Christians on New Testament practices. Others expected Christ’s imminent return or claimed a restoration through new revelation. The movements grouped here shared a time and place. They never formed one denomination.',
    refs: ['Acts 17:11', '1 Thessalonians 5:19-21'], sources: ['acts', 'revive', 'rest', 'saints'], aliases: 'Second Great Awakening Restorationism United States',
  },
  {
    id: 'ame', name: 'African Methodist Episcopal Church', year: 1816, kind: 'Self-government', from: 'methodist',
    text: 'After experiencing racial discrimination in a Methodist congregation in Philadelphia, Richard Allen and other Black Christians worked to establish churches they could govern. In 1816 representatives united as the AME Church with Allen as bishop.',
    refs: ['James 2:1-9', 'Galatians 3:26-28'], sources: ['ame'], aliases: 'AME',
  },
  {
    id: 'lds', name: 'Latter-day Saints', year: 1830, kind: 'Claim of restoration', from: 'america', related: ['nicaea'],
    text: 'Joseph Smith, Oliver Cowdery and others organized a church in 1830, the year the Book of Mormon appeared. Members understand this as a restoration of Christ’s church. The Church of Jesus Christ of Latter-day Saints describes the Father, Son and Holy Ghost as separate beings united in purpose, differing from the Nicene confession of one divine being.',
    refs: ['Isaiah 43:10-11', 'John 1:1-3', 'John 17:20-23', 'Galatians 1:8-9'], sources: ['saints', 'latter', 'nic'], aliases: 'LDS Mormonism Mormons',
  },
  {
    id: 'restoration', name: 'Stone–Campbell Restoration Movement', year: 1832, kind: 'Union', from: 'america',
    text: 'Barton W. Stone’s Christians and the Disciples associated with Thomas and Alexander Campbell sought unity through a return to New Testament faith and practice. Representatives joined in Lexington, Kentucky, in 1832. Later disagreements included worship practices and how churches should organize missions.',
    refs: ['John 17:20-23', '1 Corinthians 1:10-13'], sources: ['rest'], aliases: 'Restorationists American Restoration Movement',
  },
  {
    id: 'holiness', name: 'Wesleyan Holiness movement', year: 1835, date: 'First half of the 1800s', kind: 'Revival', from: 'methodist',
    text: 'American Methodists renewed John Wesley’s teaching on love for God and neighbor. They preached sanctification, the work of God in making a believer holy. The movement crossed church boundaries and eventually produced separate denominations.',
    refs: ['1 Thessalonians 4:3-7', '1 Thessalonians 5:23-24'], sources: ['holy3'], aliases: 'sanctification',
  },
  {
    id: 'advent', name: 'Millerites and the Advent movement', year: 1844, kind: 'Prophetic expectation', from: 'america', related: ['students'],
    text: 'William Miller’s reading of Daniel led many to expect the return of Christ in the 1840s. When October 22, 1844 passed, the event became known as the Great Disappointment. The believers went in several directions. Consider Jesus’ words about knowing the day and hour.',
    refs: ['Daniel 8:14', 'Matthew 24:36-44', 'Acts 1:6-8'], sources: ['miller', 'advent'], aliases: 'Second Advent Adventist',
  },
  {
    id: 'southern', name: 'Southern Baptist Convention', year: 1845, kind: 'Separation', from: 'baptist',
    text: 'American Baptists divided over slavery, including whether a slaveholder could be appointed as a missionary. Southern delegates formed a separate convention in 1845. This date concerns a particular American organization. Baptist churches existed more than two centuries earlier.',
    refs: ['Philemon 1:15-17', 'James 2:8-9'], sources: ['baptist2', 'sepa2'], aliases: 'SBC',
  },
  {
    id: 'sda', name: 'Seventh-day Adventists', year: 1863, kind: 'Organization', from: 'advent',
    text: 'One group emerging from the Millerite disappointment adopted the seventh-day Sabbath and kept its hope in Christ’s return. It organized as a denomination in 1863. Compare the Sabbath commandment with Paul’s instructions about how believers treat one another over the observance of days.',
    refs: ['Exodus 20:8-11', 'Romans 14:5-6', 'Colossians 2:16-17'], sources: ['advent'], aliases: 'SDA Saturday',
  },
  {
    id: 'students', name: 'Russell and the Bible Students', year: 1870, date: 'Early 1870s', kind: 'Bible study movement', from: 'america', related: ['advent'],
    text: 'Charles Taze Russell and others met for Bible study in Allegheny, Pennsylvania. Russell acknowledged the influence of Second Adventist teachers, including Jonas Wendell. This group had its own history, distinct from the Seventh-day Adventist denomination. Zion’s Watch Tower began publication in 1879.',
    refs: ['Acts 17:10-12', '1 John 4:1-3'], sources: ['wit', 'wendell'], aliases: 'Jehovah’s Witnesses JW Watchtower Pittsburgh',
  },
  {
    id: 'african', name: 'African Instituted Churches', year: 1890, date: '1800s–1900s', kind: 'Independent movements', from: 'reformation',
    text: 'In parts of sub-Saharan Africa, local Christians established churches under African leadership. Some separated from mission churches. Others began independently. They differed in worship and teaching. The Kimbanguist Church in Congo, associated with Simon Kimbangu’s ministry in 1921, is one example.',
    refs: ['Acts 8:26-39', 'Acts 14:23'], sources: ['afr', 'africa'], aliases: 'African Independent Indigenous Churches',
  },
  {
    id: 'national', name: 'National Baptist Convention', year: 1895, kind: 'Union', from: 'baptist',
    text: 'Three national Black Baptist organizations united in 1895 to coordinate work across congregations. A later disagreement over the publishing house led to separate National Baptist bodies in 1915. Several Baptist conventions carry similar names.',
    refs: ['2 Corinthians 8:16-24'], sources: ['baptist'], aliases: 'African American Black Baptists NBC',
  },
  {
    id: 'christ', name: 'Churches of Christ', year: 1906, date: 'AD 1906 · census', kind: 'Recognition', from: 'restoration',
    text: 'Some congregations opposed instrumental music in worship and missionary societies because they found no specific New Testament authorization. The U.S. religious census listed Churches of Christ separately in 1906, recording a division that had already developed.',
    refs: ['Ephesians 5:19', 'Colossians 3:16'], sources: ['rest'], aliases: 'church of Christ a cappella',
  },
  {
    id: 'pentecostal', name: 'Pentecostal churches', year: 1906, date: 'AD 1906 · Azusa Street', kind: 'Revival', from: 'holiness',
    text: 'Early Pentecostals drew on several sources, including the Holiness movement. At Azusa Street in Los Angeles, William J. Seymour preached about the Holy Ghost and spiritual gifts. Reports of speaking in tongues drew visitors who carried the message worldwide. Azusa was one influential center of a wider revival.',
    refs: ['Acts 2:1-11', '1 Corinthians 12:4-11', '1 Corinthians 14:26-33'], sources: ['char', 'pent'], aliases: 'Pentecostalism Holy Spirit',
  },
  {
    id: 'cogic', name: 'Church of God in Christ', year: 1907, kind: 'Pentecostal assembly', from: 'pentecostal', related: ['holiness'],
    text: 'Charles Harrison Mason brought a Pentecostal emphasis to an existing Holiness fellowship. The church remembers 1907 as the year of its first Pentecostal General Assembly. That date identifies a turning point in its worship and organization.',
    refs: ['Acts 2:38-39', '1 Corinthians 12:12-13'], sources: ['cogic', 'char'], aliases: 'COGIC',
  },
  {
    id: 'american-baptist', name: 'American Baptist Churches USA', year: 1907, date: 'AD 1907–1972', kind: 'Organization and name', from: 'baptist',
    text: 'The Northern Baptist Convention formed in 1907 to coordinate existing societies. It became the American Baptist Convention in 1950 and adopted the name American Baptist Churches USA in 1972. Its congregations retained local autonomy.',
    refs: ['Acts 13:1-4'], sources: ['sepa2'], aliases: 'ABCUSA',
  },
  {
    id: 'nazarene', name: 'Church of the Nazarene', year: 1908, kind: 'Union', from: 'holiness',
    text: 'Several Wesleyan Holiness groups united in stages, culminating in a meeting at Pilot Point, Texas, in 1908. They shared an emphasis on sanctification. Nazarenes and Pentecostals drew from some of the same revival currents but developed as distinct families.',
    refs: ['John 17:17-19', '1 Thessalonians 5:23'], sources: ['holiness'],
  },
  {
    id: 'assemblies', name: 'Assemblies of God', year: 1914, kind: 'Fellowship', from: 'pentecostal', related: ['oneness'],
    text: 'Pentecostal ministers gathered in Hot Springs, Arkansas, to cooperate in missions and teaching. In 1916, facing a debate about the Godhead, the General Council adopted a statement affirming the Trinity.',
    refs: ['Matthew 28:19', '2 Corinthians 13:14'], sources: ['pent'], aliases: 'AG AOG',
  },
  {
    id: 'oneness', name: 'Oneness Pentecostals', year: 1916, date: 'AD 1916 · controversy', kind: 'Doctrinal division', from: 'pentecostal', related: ['assemblies', 'nicaea'],
    text: 'Oneness believers rejected the distinction of three eternal persons in one God and emphasized baptism in Jesus’ name. The dispute divided early Pentecostals. Two Oneness bodies later united in 1945 to form the United Pentecostal Church International.',
    refs: ['Matthew 3:16-17', 'Matthew 28:19', 'Acts 2:38'], sources: ['pent', 'unye'], aliases: 'UPCI Jesus only',
  },
  {
    id: 'witnesses', name: 'Jehovah’s Witnesses', year: 1931, date: 'AD 1931 · name adopted', kind: 'Name change', from: 'students', related: ['nicaea'],
    text: 'The Watch Tower movement adopted the name Jehovah’s Witnesses in 1931. Witnesses teach that God created the Word before everything else. In the KJV, John 1:3 says, “without him was not any thing made that was made.” If every created thing came through the Word, can the Word himself belong to that class? This is a central reason Trinitarian Christians reject that reading.',
    refs: ['John 1:1-3', 'John 1:14', 'John 20:28', 'Colossians 1:15-17'], sources: ['wit', 'jwe1'], aliases: 'JW Jehovah witnesses Watchtower Watch Tower Bible Students Russell',
  },
  {
    id: 'india', name: 'Church of South India', year: 1947, kind: 'Union', from: 'anglican', related: ['presbyterian', 'congregational', 'methodist'],
    text: 'Anglican, Methodist, Congregational and Presbyterian or Reformed Christians came together in South India. This union shows how churches with different forms of government can also come back together. Several lines lead here.',
    refs: ['Ephesians 4:1-6'], sources: ['asia'], aliases: 'CSI',
  },
  {
    id: 'ucc', name: 'United Church of Christ', year: 1957, kind: 'Union', from: 'congregational', related: ['reformed'],
    text: 'The Congregational Christian Churches joined the Evangelical and Reformed Church in the United States. The similar names can be confusing. The United Church of Christ and the Churches of Christ in the Stone–Campbell movement have different organizational histories.',
    refs: ['1 Corinthians 12:12-20'], sources: ['united'], aliases: 'UCC',
  },
  {
    id: 'ethiopia', name: 'Ethiopian Orthodox Tewahedo Church', year: 1959, date: 'AD 1959 · self-government', kind: 'Self-government', from: 'oriental',
    text: 'The ancient Ethiopian church became fully self-governing after a long relationship with the Coptic Orthodox Church in Egypt. The date here records a change of administration. Christianity in Ethiopia is much older.',
    refs: ['Acts 8:26-39'], sources: ['ethiop', 'orn'],
  },
  {
    id: 'charismatic', name: 'Charismatic renewal', year: 1960, date: '1960s onward', kind: 'Cross-church renewal', from: 'pentecostal',
    text: 'Believers in established Protestant and Catholic churches embraced practices associated with Pentecostalism, such as prayer for healing and speaking in tongues. Many stayed within their own churches. The link here shows influence across traditions.',
    refs: ['1 Corinthians 12:4-11', '1 Corinthians 14:26-33'], sources: ['newpent'], aliases: 'spiritual gifts',
  },
  {
    id: 'declaration', name: 'Rome and Constantinople revisit 1054', year: 1965, kind: 'Reconciliation', eventOf: 'catholic', related: ['orthodox', 'schism'],
    text: 'Pope Paul VI and Patriarch Athenagoras I expressed regret over the events of 1054 and removed the censures from the memory of their churches. Both acknowledged that further differences remained. Full communion was still a goal.',
    refs: ['Matthew 5:23-24'], sources: ['papa'],
  },
  {
    id: 'independent', name: 'Independent Christian Churches', year: 1967, date: 'AD 1967–1969', kind: 'Separation', from: 'restoration',
    text: 'Disagreement over baptism in mission work had already begun in the 1920s. As the Disciples reorganized in the late 1960s, many congregations withdrew. They often use the names Christian Church or Church of Christ locally.',
    refs: ['Acts 8:35-38'], sources: ['rest'],
  },
  {
    id: 'disciples', name: 'Christian Church (Disciples of Christ)', year: 1968, kind: 'Reorganization', from: 'restoration',
    text: 'One stream of the Stone–Campbell movement reorganized and took its present denominational name. The name Disciples goes back to the much earlier movement to unite Christians.',
    refs: ['John 17:20-23'], sources: ['rest', 'firsters'],
  },
  {
    id: 'umc', name: 'United Methodist Church', year: 1968, kind: 'Union', from: 'methodist',
    text: 'The Methodist Church and the Evangelical United Brethren Church joined to form the United Methodist Church. Other Methodist bodies, including the African Methodist Episcopal Church, continued independently.',
    refs: ['Ephesians 4:1-6'], sources: ['method', 'ame'], aliases: 'UMC',
  },
  {
    id: 'nondenominational', name: 'Nondenominational churches', year: 2024, date: '2023–2024 · U.S. survey', kind: 'Modern description', from: 'reformation',
    text: 'Many congregations describe themselves as simply Christian or nondenominational. In the U.S., Pew tracks nondenominational Protestants as a distinct group. The survey date measures identification. These churches have no single founder or founding year. Ask what an individual church teaches and how it is governed.',
    refs: ['1 Corinthians 1:10-13', 'Acts 17:11'], sources: ['indie2'], aliases: 'non denominational independent evangelical community church',
  },
];

export const byChurchId = new Map(churchEntries.map(item => [item.id, item]));
export const byDate = [...churchEntries].sort((a, b) => a.year - b.year);
export const churchRoot = byChurchId.get('apostles')!;
export const dateOf = (item: ChurchEntry) => item.date ?? 'AD ' + item.year;
export const childrenOf = (item: ChurchEntry) => byDate.filter(child => child.from === item.id);
export const milestonesOf = (item: ChurchEntry) => byDate.filter(child => child.eventOf === item.id);

export function pathTo(item: ChurchEntry): ChurchEntry[] {
  const path = [item];
  let parent = item.from ?? item.eventOf;
  while (parent) {
    const next = byChurchId.get(parent);
    if (!next || path.includes(next)) throw new Error('Invalid church history path for ' + item.id);
    path.unshift(next);
    parent = next.from;
  }
  return path;
}

const normalize = (value: string) => value.normalize('NFD').toLowerCase()
  .replace(/\b(?:a\.?d|c\.?e)\b\.?/g, 'ad')
  .replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9:]+/g, ' ').trim();

// Search the dates as printed. Do not turn representative sort years into historical claims.
export function findChurches(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return byDate;
  return byDate.filter(item => {
    const value = normalize([item.name, item.kind, item.aliases, dateOf(item), item.text, ...item.refs].join(' '));
    return words.every(word => value.includes(word));
  });
}
