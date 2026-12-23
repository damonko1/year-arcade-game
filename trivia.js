// Independent events ordered from more specific to more recognizable.
export const bank =
  `1804|Haiti declares independence from France.|Lewis and Clark set out on their expedition.|Napoleon crowns himself emperor.
1815|Mount Tambora erupts in Indonesia.|The Congress of Vienna concludes.|Napoleon loses the Battle of Waterloo.
1848|The Seneca Falls women's rights convention takes place.|Marx and Engels publish The Communist Manifesto.|Gold is discovered at Sutter's Mill in California.
1859|Charles Dickens publishes A Tale of Two Cities.|Big Ben first rings out in London.|Darwin publishes On the Origin of Species.
1865|Lewis Carroll publishes Alice's Adventures in Wonderland.|The Thirteenth Amendment is ratified in the US.|Abraham Lincoln is assassinated.
1876|The first modern National League baseball season begins.|Colorado becomes the 38th US state.|Alexander Graham Bell receives his US telephone patent.
1889|Nintendo starts out making playing cards in Kyoto.|Vincent van Gogh paints The Starry Night.|The Eiffel Tower opens to the public.
1896|Henri Becquerel discovers natural radioactivity.|The first Dow Jones Industrial Average is published.|Athens hosts the first modern Olympic Games.
1903|The first Tour de France takes place.|Boston beats Pittsburgh in the first modern World Series.|The Wright brothers make their first powered flight.
1912|The Girl Scouts are founded in Savannah, Georgia.|The first Oreo cookies go on sale.|The Titanic sinks on its maiden voyage.
1920|The league that becomes the NFL is founded in Canton, Ohio.|Prohibition takes effect nationwide in the US.|The US ratifies the 19th Amendment on women's suffrage.
1925|Virginia Woolf publishes Mrs Dalloway.|The Scopes trial takes place in Tennessee.|F. Scott Fitzgerald publishes The Great Gatsby.
1928|Amelia Earhart becomes the first woman to cross the Atlantic by plane as a passenger.|Alexander Fleming discovers penicillin.|Mickey Mouse hits theaters in Steamboat Willie.
1939|The first Little League baseball game is played.|The Wizard of Oz opens in US theaters.|Germany invades Poland, starting World War II in Europe.
1945|The American League's Detroit Tigers win the World Series against the Cubs.|The United Nations officially comes into existence.|World War II ends.
1955|Rosa Parks refuses to give up her bus seat in Montgomery.|Ray Kroc opens his first McDonald’s in Illinois.|Disneyland opens in California.
1957|Dr. Seuss publishes The Cat in the Hat.|The Little Rock Nine enter Central High School.|Sputnik 1 becomes the first artificial satellite in orbit.
1963|The BBC premieres Doctor Who.|Martin Luther King Jr. delivers his “I Have a Dream” speech.|President John F. Kennedy is assassinated in Dallas.
1969|The Mets win their first World Series.|Woodstock draws a huge crowd to a farm in New York.|Apollo 11 lands on the Moon.
1977|Apple releases the Apple II computer.|Elvis Presley dies at Graceland.|The first Star Wars film hits theaters.
1984|Prince releases the album Purple Rain.|Los Angeles hosts the Summer Olympics for the second time.|Apple introduces the original Macintosh.
1989|Nintendo launches the Game Boy in Japan.|Taylor Swift is born in Pennsylvania.|The Berlin Wall falls.
1991|Nirvana releases Nevermind.|The first public website goes online at CERN.|The Soviet Union dissolves.
1995|Michael Jordan announces his NBA return with “I'm back.”|Pixar releases Toy Story.|Microsoft launches Windows 95.
1997|IBM’s Deep Blue defeats Garry Kasparov in a chess match.|The first Harry Potter book is published in the UK.|James Cameron's Titanic hits US theaters.
1999|Serena Williams wins her first Grand Slam singles title.|SpongeBob SquarePants debuts on Nickelodeon.|People prepare for the Y2K bug as New Year's Eve approaches.
2001|Wikipedia goes live.|Shrek opens in theaters.|Apple unveils the first iPod.
2004|Gmail launches on April Fools’ Day.|The Boston Red Sox end an 86-year World Series drought.|Facebook launches at Harvard.
2007|Netflix introduces streaming in the US.|The final Harry Potter novel goes on sale.|Steve Jobs unveils the first iPhone.
2009|Minecraft gets its first public release.|James Cameron’s Avatar opens in theaters.|Barack Obama is sworn in as US president for the first time.
2012|The Avengers first assemble in their own Marvel movie.|PSY’s Gangnam Style goes viral.|London hosts its third Summer Olympics.
2014|The Ice Bucket Challenge goes viral for ALS awareness.|Taylor Swift releases the album 1989.|Germany beats Argentina in the men's World Cup final in Brazil.
2016|The Chicago Cubs break a 108-year World Series drought.|Pokémon GO launches.|The UK votes to leave the European Union.
2019|Lil Nas X breaks the Billboard Hot 100 record for weeks at number one with Old Town Road.|Avengers: Endgame opens in theaters.|Fire damages Notre-Dame cathedral in Paris.
2020|Animal Crossing: New Horizons lands on Nintendo Switch.|Parasite becomes the first non-English-language film to win Best Picture.|The WHO declares COVID-19 a pandemic.
2022|Wordle is acquired by The New York Times.|ChatGPT launches publicly.|Argentina wins the men's World Cup in Qatar.
2023|The Eras Tour kicks off in Arizona.|India's Chandrayaan-3 lands on the Moon.|Barbie and Oppenheimer share a US opening weekend.
2024|The first Apple Vision Pro headsets go on sale in the US.|A total solar eclipse crosses Mexico, the US and Canada.|Paris hosts the Summer Olympics for the third time.`
    .split("\n")
    .map((line) => {
      const [year, ...clues] = line.split("|");
      return { year: Number(year), clues };
    });
