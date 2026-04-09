// This type describes the season results for one team.
// Think of it like a snapshot of how that team has performed overall.
export interface TeamRecord {
  teamId: string;
  teamName: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
}

// This type describes the result of one head-to-head game.
// It stores both teams, their scores, and the basic outcome details.
export interface MatchupResult {
  matchupId: string;
  week: number;
  homeTeamId: string;
  homeTeamName: string;
  homeScore: number;
  awayTeamId: string;
  awayTeamName: string;
  awayScore: number;
  winnerTeamId: string | null;
  loserTeamId: string | null;
  isTie: boolean;
}

// This type describes one team's score in one specific week.
// It is the raw building block we use for league-wide scoring math.
export interface WeeklyTeamScore {
  week: number;
  teamId: string;
  teamName: string;
  score: number;
}

// This type describes one row in the standings table.
// It includes rank plus a few useful summary numbers for sorting and display.
export interface LeagueStandingsRow {
  rank: number;
  teamId: string;
  teamName: string;
  wins: number;
  losses: number;
  ties: number;
  gamesPlayed: number;
  winPercentage: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDifferential: number;
}

// This type stores a plain-English style summary of one matchup outcome.
// It is included now so the stats engine has room to grow later.
export interface MatchupInsight {
  matchupId: string;
  week: number;
  winnerTeamId: string | null;
  loserTeamId: string | null;
  margin: number;
  isTie: boolean;
}

// This type groups the main league-wide stats into one reusable object.
// It lets other parts of the app ask for one summary instead of many separate calls.
export interface LeagueSummaryStats {
  highestScoringTeam: TeamRecord | null;
  lowestScoringTeam: TeamRecord | null;
  averageScore: number;
  scoreStandardDeviation: number;
  biggestWin: MatchupResult | null;
  worstLoss: MatchupResult | null;
  closestMatchup: MatchupResult | null;
}

// This helper rounds a number to 2 decimal places.
// We do this once in one place so every stat follows the same rule.
const roundToTwoDecimals = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

// This helper calculates how many points separated the two teams in a matchup.
// We always use the absolute value because a spread should never be negative.
const getMatchupMargin = (matchup: MatchupResult): number =>
  Math.abs(matchup.homeScore - matchup.awayScore);

// This helper safely totals a list of numbers.
// If the array is empty, reduce still works because we start from 0.
const sumNumbers = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

// This helper builds the common standings row shape for one team.
// Keeping this logic together makes the main standings function easier to read.
const toStandingsRow = (team: TeamRecord): Omit<LeagueStandingsRow, "rank"> => {
  const gamesPlayed = team.wins + team.losses + team.ties;
  const weightedWins = team.wins + team.ties * 0.5;
  const winPercentage = gamesPlayed === 0 ? 0 : weightedWins / gamesPlayed;
  const pointDifferential = team.pointsFor - team.pointsAgainst;

  return {
    teamId: team.teamId,
    teamName: team.teamName,
    wins: team.wins,
    losses: team.losses,
    ties: team.ties,
    gamesPlayed,
    winPercentage: roundToTwoDecimals(winPercentage),
    pointsFor: roundToTwoDecimals(team.pointsFor),
    pointsAgainst: roundToTwoDecimals(team.pointsAgainst),
    pointDifferential: roundToTwoDecimals(pointDifferential),
  };
};

// This function sorts teams into standings order.
// Rule 1: more wins is better.
// Rule 2: if wins match, fewer losses is better.
// Rule 3: if both still match, more points scored is better.
// Rule 4: if everything above is tied, team name keeps the result stable and predictable.
export const calculateStandings = (teams: TeamRecord[]): LeagueStandingsRow[] =>
  teams
    .map(toStandingsRow)
    .sort((teamA, teamB) => {
      if (teamB.wins !== teamA.wins) {
        return teamB.wins - teamA.wins;
      }

      if (teamA.losses !== teamB.losses) {
        return teamA.losses - teamB.losses;
      }

      if (teamB.pointsFor !== teamA.pointsFor) {
        return teamB.pointsFor - teamA.pointsFor;
      }

      return teamA.teamName.localeCompare(teamB.teamName);
    })
    .map((team, index) => ({
      ...team,
      rank: index + 1,
    }));

// This function finds the league-wide average from weekly score entries.
// If there are no scores, we safely return 0 instead of dividing by zero.
export const calculateAverageScore = (scores: WeeklyTeamScore[]): number => {
  if (scores.length === 0) {
    return 0;
  }

  const totalScore = sumNumbers(scores.map((entry) => entry.score));
  return roundToTwoDecimals(totalScore / scores.length);
};

// This function measures how spread out the weekly scores are from the average.
// A bigger result means team scores vary more from week to week.
export const calculateScoreStandardDeviation = (
  scores: WeeklyTeamScore[],
): number => {
  if (scores.length === 0) {
    return 0;
  }

  const averageScore = calculateAverageScore(scores);
  const variance =
    sumNumbers(
      scores.map((entry) => {
        const distanceFromAverage = entry.score - averageScore;
        return distanceFromAverage * distanceFromAverage;
      }),
    ) / scores.length;

  return roundToTwoDecimals(Math.sqrt(variance));
};

// This function returns the team with the most points scored across the season.
// If multiple teams are tied, the first highest team in the list is kept.
export const getHighestScoringTeam = (teams: TeamRecord[]): TeamRecord | null =>
  teams.reduce<TeamRecord | null>((highestTeam, currentTeam) => {
    if (highestTeam === null || currentTeam.pointsFor > highestTeam.pointsFor) {
      return currentTeam;
    }

    return highestTeam;
  }, null);

// This function returns the team with the fewest points scored across the season.
// If multiple teams are tied, the first lowest team in the list is kept.
export const getLowestScoringTeam = (teams: TeamRecord[]): TeamRecord | null =>
  teams.reduce<TeamRecord | null>((lowestTeam, currentTeam) => {
    if (lowestTeam === null || currentTeam.pointsFor < lowestTeam.pointsFor) {
      return currentTeam;
    }

    return lowestTeam;
  }, null);

// This function finds the matchup with the largest winning margin.
// Tied games count as a 0-point margin, so they will not beat real blowouts.
export const getBiggestWin = (
  matchups: MatchupResult[],
): MatchupResult | null =>
  matchups.reduce<MatchupResult | null>((biggestMatchup, currentMatchup) => {
    if (
      biggestMatchup === null ||
      getMatchupMargin(currentMatchup) > getMatchupMargin(biggestMatchup)
    ) {
      return currentMatchup;
    }

    return biggestMatchup;
  }, null);

// This function finds the matchup representing the worst loss.
// In practical terms, that is the same game as the biggest win because one team's blowout win
// is the other team's blowout loss.
export const getWorstLoss = (
  matchups: MatchupResult[],
): MatchupResult | null => getBiggestWin(matchups);

// This function finds the matchup decided by the smallest margin.
// Ties naturally become the closest possible result because their margin is 0.
export const getClosestMatchup = (
  matchups: MatchupResult[],
): MatchupResult | null =>
  matchups.reduce<MatchupResult | null>((closestMatchup, currentMatchup) => {
    if (
      closestMatchup === null ||
      getMatchupMargin(currentMatchup) < getMatchupMargin(closestMatchup)
    ) {
      return currentMatchup;
    }

    return closestMatchup;
  }, null);

// This function builds one combined league summary object.
// It is useful when a page or API needs the main league stats all at once.
export const buildLeagueSummaryStats = (
  teams: TeamRecord[],
  matchups: MatchupResult[],
  scores: WeeklyTeamScore[],
): LeagueSummaryStats => ({
  highestScoringTeam: getHighestScoringTeam(teams),
  lowestScoringTeam: getLowestScoringTeam(teams),
  averageScore: calculateAverageScore(scores),
  scoreStandardDeviation: calculateScoreStandardDeviation(scores),
  biggestWin: getBiggestWin(matchups),
  worstLoss: getWorstLoss(matchups),
  closestMatchup: getClosestMatchup(matchups),
});
