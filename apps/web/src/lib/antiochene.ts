// Direct English study drafts from P. de Lagarde (1883), pp. 371–372, 442–443.
// Chapter and verse boundaries follow the print. Familiar English names distinguish
// the two kings called Ioram. Retain differences from Brenton and the KJV.
import type { OTSource, StudyVerse } from '@sb/shared';

export function lines(text: string): StudyVerse[] {
  return text.trim().split('\n').map((line, i) => [String(i + 1), line.trim()]);
}

export const antiochene: OTSource = {
  '2KI': { 8: lines(`
Elisha spoke to the woman whose son he had restored to life. “Get up and go, you, your son and your household, and live as strangers wherever you find a place. For the Lord has called for a famine upon the land, and it will be upon the land seven years.” And indeed it came upon the land seven years.
The woman did as the man of God said. She went with her household and lived as a stranger in the land of the Philistines for seven years, as the man of God had told her.
At the end of the seven years of famine the woman returned from the land of the Philistines and went out to appeal to the king for her house and her fields.
The king was speaking with Gehazi, the servant of Elisha the man of God. “Tell me all the great things Elisha has done.”
As he was telling the king how Elisha had restored her dead son to life, there was the woman whose son he had restored, appealing to the king for her house and fields. Gehazi said, “My lord the king, this is the woman, and this is her son whom Elisha restored to life.”
The king questioned her, and the woman told the king everything. The king assigned her a eunuch, saying, “Restore all that is hers and all the produce of her fields from the day she left the land until now.”
Elisha came to Damascus. Ben-hadad king of Syria was ill, and word reached him, “The man of God has come here.”
The king said to Hazael, “Take a gift in your hand and go to meet the man of God. Inquire of the Lord through him and ask, ‘Will I survive this illness of mine?’”
Hazael went to meet Elisha and took gifts in his hand from all the good things of Damascus, a load for forty camels. He came and stood before Elisha and said, “Your son Ben-hadad king of Syria sent me to you to ask, ‘Will I survive this illness of mine?’”
Elisha said, “Go and tell him, ‘You will surely live.’ Yet he will surely die, just as the Lord has shown me.”
Hazael stood facing him and set the gifts before him until he grew ashamed. The man of God wept.
Hazael said, “Why is my lord weeping?” Elisha told him, “Because I know what you will do to the children of Israel. You will burn their fortified towns, kill their chosen men with the sword, dash their infants to the ground and tear open their pregnant women.”
Hazael said, “Who is your servant, a dead dog, that I should do this great thing?” Elisha said to him, “The Lord has shown me you reigning over Syria.”
Hazael left Elisha the man of God and came to his lord. His lord asked him, “What did Elisha tell you?” Hazael replied, “He told me you would surely live.”
The next day he took the coverlet, dipped it in water and put it over his face, and he died. Hazael reigned over Syria in his place.
In the fifth year of Joram son of Ahab king of Israel and of Jehoshaphat king of Judah, Jehoram son of Jehoshaphat became king of Judah.
Jehoram was thirty-two years old when he became king, and he reigned eight years in Jerusalem.
He walked in the way of the kings of Israel, just as the house of Ahab had done, for he had Ahab’s daughter as wife. He did evil before the Lord.
The Lord was unwilling to destroy Judah for the sake of David his servant, as he had promised him that he would give him and his sons a lamp for all time.
In Jehoram’s days Edom rebelled against the hand of Judah, and they set a king over themselves.
Jehoram went up from Zior with all his chariots. He rose at night, fell upon Edom and struck Edom, the people surrounding him and the commanders of his chariots. The people fled to their tents.
Edom rebelled, refusing to submit to Judah to this day. At that time Libnah also rebelled.
As for the rest of Jehoram’s accounts and all that he did, are these not written in the book of the chronicles of the kings of Judah?
Jehoram slept with his fathers and was buried with his fathers in the city of David. His son Ahaziah reigned in his place.
In the eleventh year of Joram son of Ahab king of Israel, Ahaziah became king.
Ahaziah son of Jehoram was twenty-two years old when he became king, and he reigned one year in Jerusalem. His mother’s name was Athaliah, daughter of Ahab king of Israel.
He walked in the way of Ahab’s house and did evil before the Lord, just like Ahab’s house, for he was a son-in-law of Ahab’s house.
Ahaziah went with Joram son of Ahab to war against Hazael king of Syria at Ramoth-gilead. The Syrians struck Joram.
King Joram returned to Jezreel for treatment of the wounds the Syrians had inflicted on him at Ramoth-gilead when he fought Hazael king of Syria. Ahaziah son of Jehoram king of Judah went down to see Joram son of Ahab king of Israel, for he was ill in Jezreel.
`) },
  '2CH': {
    21: lines(`
Jehoshaphat slept with his fathers and was buried with his fathers in the city of David. His son Jehoram reigned in his place.
Jehoram had six brothers, sons of Jehoshaphat, namely Azariah, Jehiel, Zechariah, Azariah, Michael and Shephatiah. All these were sons of Jehoshaphat king of Judah.
Jehoshaphat their father gave them many gifts of silver, gold and weapons, along with fortified cities in Judah. He gave the kingdom to Jehoram because he was the firstborn.
Jehoram rose to his father’s throne and grew strong. He killed all his brothers with the sword and some of the rulers of Judah as well.
Jehoram was thirty-two years old when he became king, and he reigned eight years in Jerusalem.
He walked in the way of the kings of Israel, as the house of Ahab had done, for Ahab’s daughter was his wife. He did evil before the Lord.
The Lord was unwilling to destroy David’s house because of the covenant he had made with David and his promise to give him and his sons a lamp for all time.
In those days Edom rebelled against the hand of Judah, and they set a king over themselves.
Jehoram went away with his commanders. All his chariots and all the cavalry were with him. Jehoram rose at night and struck the Edomites surrounding him and all the chariot commanders. The people fled to their tents.
Edom rebelled against the hand of Judah to this day. At that time Libnah broke away from Jehoram’s rule because he had forsaken the Lord, the God of his fathers.
He himself also made high places in the cities of Judah, led the people of Jerusalem into prostitution and led Judah astray.
A writing came to him from Elijah the prophet, saying, “Thus says the Lord, the God of David your father. Because you have not walked in the way of Jehoshaphat your father or in the ways of Asa king of Judah,
but have walked in the ways of the kings of Israel and led Judah and the inhabitants of Jerusalem into prostitution as the house of Ahab did, and have killed your brothers, your father’s sons, who were better than you,
therefore, look, the Lord will strike you with a great blow against your people, your sons, your wives and all your belongings.
You yourself will suffer a grievous illness, a disease of your belly, until your bowels come out because of your illness, day after day.”
The Lord stirred up against Jehoram the Philistines, the Arabs and the neighbors of the Ethiopians.
They came up against Judah, overpowered it and carried off all the property they found in the king’s house, along with his sons and daughters. No son was left to him except Ahaziah, the youngest of his sons.
After all this the Lord struck him in the belly with an illness for which there is no cure.
As day followed day and the time of his days came to two days, his bowels came out with his belly in his illness. He died of a grievous disease. His people made no funeral procession or burning for him like the burning for his fathers.
Jehoram was thirty-two years old when he became king. He reigned eight years in Jerusalem and died without praise. He was buried in the city of David, outside the tombs of the kings.
`),
    22: lines(`
The inhabitants of Jerusalem made Ahaziah his youngest son king in his place, because the raiding party that came against them from the Arabs and the Amazoneim had killed all the older ones in the camp. So Ahaziah son of Jehoram became king of Judah.
Ahaziah was twenty-two years old when he became king, and he reigned one year in Jerusalem. His mother’s name was Athaliah, daughter of Ahab.
He too walked in the ways of Ahab’s house, for his mother advised him to sin.
Ahaziah did evil in the Lord’s eyes like the house of Ahab, for after his father died they were his advisers, to his destruction.
He followed their advice. Ahaziah went with Joram king of Israel to war against Hazael king of Syria at Ramoth-gilead. The archers struck Joram.
Joram returned to Jezreel for treatment of the wounds the Syrians inflicted on him at Ramoth when he fought Hazael king of Syria. Ahaziah son of Jehoram king of Judah went down to see Joram son of Ahab in Jezreel because he was ill.
Ahaziah’s downfall came from God through his visit to Joram. When Ahaziah arrived, Joram went out with him to meet Jehu son of Nimshi, the Lord’s anointed, whom the Lord had anointed to destroy the house of Ahab.
As Jehu took vengeance on Ahab’s house, he found the rulers of Judah and Ahaziah’s brothers who served Ahaziah, and killed them.
Jehu ordered a search for Ahaziah. They caught him receiving treatment in Samaria and brought him to Jehu, who killed him. They buried him, for he said, “He is a son of Jehoshaphat, who sought the Lord with all his heart.” Ahaziah’s house had no strength to secure the kingdom.
Athaliah, Ahaziah’s mother, saw that her son was dead. She rose up and destroyed all the royal offspring in the house of Judah.
Jehoshabeath the king’s daughter took Joash son of Ahaziah and stole him away from among the king’s sons who were being put to death. She put him and his nurse in the bedchamber. Jehoshabeath, daughter of King Jehoram, sister of Ahaziah and wife of Jehoiada the priest, hid Joash from Athaliah, and she did not kill him.
Joash was hidden with Jehoiada in the house of God for six years, and Athaliah reigned over the land.
`),
  },
};

export const ageGreek: Record<number, string> = {
  12008026: 'υἱὸς εἴκοσι καὶ δύο ἐτῶν ἦν Ὀχοζίας υἱὸς Ιωραμ ἐν τῷ βασιλεύειν αὐτόν, καὶ ἐβασίλευσεν ἐνιαυτὸν ἐν Ιερουσαλημ, καὶ ὄνομα τῆς μητρὸς αὐτοῦ Γοθολια θυγάτηρ Αχααβ βασιλέως Ισραηλ.',
  14022002: 'υἱὸς ὢν εἴκοσι καὶ δύο ἐτῶν Ὀχοζίας ἐν τῷ βασιλεύειν αὐτόν, καὶ ἐνιαυτὸν ἕνα ἐβασίλευσεν ἐν Ιερουσαλημ, καὶ ὄνομα τῇ μητρὶ αὐτοῦ Γοθολια θυγάτηρ Αχααβ.',
};

// External published translations, indexed by the corresponding passage in 1 Kings.
export const robker = [
  ['1:1–4', 'https://jonathanrobker.com/2021/02/24/2-sam-251-4-1-kgs-11-4-ant/'],
  ['1:5–10', 'https://jonathanrobker.com/2021/03/03/2-sam-255-10-1-kgs-15-10-ant/'],
  ['1:11–14', 'https://jonathanrobker.com/2021/03/10/translation-of-2-sam-2511-14-1-kgs-111-14-ant/'],
  ['1:15–21', 'https://jonathanrobker.com/2021/03/17/2-sam-2515-21-1-kgs-115-21-ant/'],
  ['1:22–27', 'https://jonathanrobker.com/2021/03/24/translation-of-2-sam-2522-27-1-kgs-122-27-ant/'],
  ['1:28–37', 'https://jonathanrobker.com/2021/04/01/translation-of-2-sam-2528-37-1-kgs-128-37-ant/'],
  ['1:38–40', 'https://jonathanrobker.com/2021/04/07/translation-of-2-sam-2538-40-1-kgs-138-40-ant/'],
  ['1:41–49', 'https://jonathanrobker.com/2021/04/14/translation-of-2-sam-2541-49-1-kgs-141-49-ant/'],
  ['1:50–53', 'https://jonathanrobker.com/2021/04/21/translation-of-2-sam-2550-53-1-kgs-150-53-ant/'],
  ['2:1–11', 'https://jonathanrobker.com/2021/04/28/translation-of-2-sam-261-11-1-kgs-21-11-ant/'],
  ['2:12–25', 'https://jonathanrobker.com/2021/05/05/translation-of-1-kgs-11-14-ant-1-kgs-112-25-mt/'],
  ['2:26–27', 'https://jonathanrobker.com/2021/05/12/translation-of-3-reigns-115-16-ant-cf-3-reigns-1-kgs-226-27/'],
  ['2:28–35', 'https://jonathanrobker.com/2021/05/19/translation-of-3-reigns-117-24-ant-3-reigns-1-kgs-228-35/'],
  ['Greek 2:1–14 (after 2:35)', 'https://jonathanrobker.com/2021/05/26/translation-of-1-kgs-21-14-ant-3-reigns-235a-o/'],
  ['2:36–46', 'https://jonathanrobker.com/2021/06/02/translation-of-1-kgs-215-25-ant-3-reigns-1-kgs-236-46a/'],
  ['Greek 2:26–37 (after 2:46)', 'https://jonathanrobker.com/2021/06/10/translation-of-1-kgs-226-37-ant-3-reigns-246a-l/'],
] as const;
