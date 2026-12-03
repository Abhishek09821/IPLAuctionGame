#!/usr/bin/env python3
"""
Builds data/players_seed.json directly from official Cricsheet ball-by-ball CSV datasets.
Never fabricates statistics: unavailable formats or divide-by-zero metrics remain None (NULL).
"""

import csv
import io
import json
import os
import zipfile
from collections import defaultdict

CRICSHEET_DIR = "/tmp/cricsheet"
OUTPUT_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "players_seed.json")

FULL_NAME_MAP = {
    "V Kohli": "Virat Kohli",
    "RG Sharma": "Rohit Sharma",
    "MS Dhoni": "MS Dhoni",
    "SK Raina": "Suresh Raina",
    "S Dhawan": "Shikhar Dhawan",
    "DA Warner": "David Warner",
    "AB de Villiers": "AB de Villiers",
    "CH Gayle": "Chris Gayle",
    "RA Jadeja": "Ravindra Jadeja",
    "JJ Bumrah": "Jasprit Bumrah",
    "SL Malinga": "Lasith Malinga",
    "SP Narine": "Sunil Narine",
    "AD Russell": "Andre Russell",
    "KA Pollard": "Kieron Pollard",
    "R Ashwin": "Ravichandran Ashwin",
    "YS Chahal": "Yuzvendra Chahal",
    "B Kumar": "Bhuvneshwar Kumar",
    "DJ Bravo": "Dwayne Bravo",
    "SR Watson": "Shane Watson",
    "KD Karthik": "Dinesh Karthik",
    "RV Uthappa": "Robin Uthappa",
    "AT Rayudu": "Ambati Rayudu",
    "G Gambhir": "Gautam Gambhir",
    "V Sehwag": "Virender Sehwag",
    "SR Tendulkar": "Sachin Tendulkar",
    "SC Ganguly": "Sourav Ganguly",
    "R Dravid": "Rahul Dravid",
    "VVS Laxman": "VVS Laxman",
    "Yuvraj Singh": "Yuvraj Singh",
    "Harbhajan Singh": "Harbhajan Singh",
    "Z Khan": "Zaheer Khan",
    "A Kumble": "Anil Kumble",
    "IK Pathan": "Irfan Pathan",
    "YK Pathan": "Yusuf Pathan",
    "KL Rahul": "KL Rahul",
    "SA Yadav": "Suryakumar Yadav",
    "HH Pandya": "Hardik Pandya",
    "KH Pandya": "Krunal Pandya",
    "RR Pant": "Rishabh Pant",
    "SV Samson": "Sanju Samson",
    "SS Iyer": "Shreyas Iyer",
    "Shubman Gill": "Shubman Gill",
    "YBK Jaiswal": "Yashasvi Jaiswal",
    "RD Gaikwad": "Ruturaj Gaikwad",
    "Ishan Kishan": "Ishan Kishan",
    "Mohammed Shami": "Mohammed Shami",
    "Mohammed Siraj": "Mohammed Siraj",
    "Arshdeep Singh": "Arshdeep Singh",
    "Kuldeep Yadav": "Kuldeep Yadav",
    "AR Patel": "Axar Patel",
    "JC Buttler": "Jos Buttler",
    "BA Stokes": "Ben Stokes",
    "JM Bairstow": "Jonny Bairstow",
    "EJG Morgan": "Eoin Morgan",
    "KP Pietersen": "Kevin Pietersen",
    "A Flintoff": "Andrew Flintoff",
    "JC Archer": "Jofra Archer",
    "SM Curran": "Sam Curran",
    "LS Livingstone": "Liam Livingstone",
    "PD Salt": "Phil Salt",
    "PJ Cummins": "Pat Cummins",
    "MA Starc": "Mitchell Starc",
    "JR Hazlewood": "Josh Hazlewood",
    "SPD Smith": "Steve Smith",
    "GJ Maxwell": "Glenn Maxwell",
    "MP Stoinis": "Marcus Stoinis",
    "MR Marsh": "Mitchell Marsh",
    "TM Head": "Travis Head",
    "AC Gilchrist": "Adam Gilchrist",
    "RT Ponting": "Ricky Ponting",
    "ML Hayden": "Matthew Hayden",
    "MEK Hussey": "Michael Hussey",
    "SK Warne": "Shane Warne",
    "B Lee": "Brett Lee",
    "GD McGrath": "Glenn McGrath",
    "MG Johnson": "Mitchell Johnson",
    "KS Williamson": "Kane Williamson",
    "BB McCullum": "Brendon McCullum",
    "TA Boult": "Trent Boult",
    "TG Southee": "Tim Southee",
    "LRPL Taylor": "Ross Taylor",
    "MJ Santner": "Mitchell Santner",
    "DP Conway": "Devon Conway",
    "R Ravindra": "Rachin Ravindra",
    "DL Vettori": "Daniel Vettori",
    "F du Plessis": "Faf du Plessis",
    "Q de Kock": "Quinton de Kock",
    "K Rabada": "Kagiso Rabada",
    "A Nortje": "Anrich Nortje",
    "H Klaasen": "Heinrich Klaasen",
    "DA Miller": "David Miller",
    "JH Kallis": "Jacques Kallis",
    "GC Smith": "Graeme Smith",
    "DW Steyn": "Dale Steyn",
    "M Morkel": "Morne Morkel",
    "SM Pollock": "Shaun Pollock",
    "Imran Tahir": "Imran Tahir",
    "Rashid Khan": "Rashid Khan",
    "Mohammad Nabi": "Mohammad Nabi",
    "Noor Ahmad": "Noor Ahmad",
    "Mujeeb Ur Rahman": "Mujeeb Ur Rahman",
    "N Pooran": "Nicholas Pooran",
    "SO Hetmyer": "Shimron Hetmyer",
    "DJG Sammy": "Daren Sammy",
    "BC Lara": "Brian Lara",
    "S Chanderpaul": "Shivnarine Chanderpaul",
    "M Muralitharan": "Muttiah Muralitharan",
    "KC Sangakkara": "Kumar Sangakkara",
    "DPMD Jayawardene": "Mahela Jayawardene",
    "ST Jayasuriya": "Sanath Jayasuriya",
    "TM Dilshan": "Tillakaratne Dilshan",
    "AD Mathews": "Angelo Mathews",
    "PWH de Silva": "Wanindu Hasaranga",
    "M Pathirana": "Matheesha Pathirana",
    "Babar Azam": "Babar Azam",
    "Mohammad Rizwan": "Mohammad Rizwan",
    "Shaheen Shah Afridi": "Shaheen Shah Afridi",
    "Shoaib Akhtar": "Shoaib Akhtar",
    "Shahid Afridi": "Shahid Afridi",
    "Wasim Akram": "Wasim Akram",
    "Waqar Younis": "Waqar Younis",
    "Saeed Ajmal": "Saeed Ajmal",
    "Shakib Al Hasan": "Shakib Al Hasan",
    "Mustafizur Rahman": "Mustafizur Rahman",
    "Tamim Iqbal": "Tamim Iqbal",
    "Mushfiqur Rahim": "Mushfiqur Rahim",
    "A Nehra": "Ashish Nehra",
    "AM Rahane": "Ajinkya Rahane",
    "M Vijay": "Murali Vijay",
    "WP Saha": "Wriddhiman Saha",
    "PP Chawla": "Piyush Chawla",
    "A Mishra": "Amit Mishra",
    "MM Sharma": "Mohit Sharma",
    "UT Yadav": "Umesh Yadav",
    "I Sharma": "Ishant Sharma",
    "HV Patel": "Harshal Patel",
    "SN Thakur": "Shardul Thakur",
    "S Dube": "Shivam Dube",
    "RK Singh": "Rinku Singh",
    "Tilak Varma": "Tilak Varma",
    "Abhishek Sharma": "Abhishek Sharma",
    "Nithish Kumar Reddy": "Nitish Kumar Reddy",
    "CV Varun": "Varun Chakravarthy",
    "Ravi Bishnoi": "Ravi Bishnoi",
    "DL Chahar": "Deepak Chahar",
    "T Natarajan": "T Natarajan",
    "Washington Sundar": "Washington Sundar",
    "R Tewatia": "Rahul Tewatia",
    "R Parag": "Riyan Parag",
    "MK Pandey": "Manish Pandey",
    "N Rana": "Nitish Rana",
    "RA Tripathi": "Rahul Tripathi",
    "MA Agarwal": "Mayank Agarwal",
    "PP Shaw": "Prithvi Shaw",
    "D Padikkal": "Devdutt Padikkal",
    "PK Garg": "Priyam Garg",
    "Avesh Khan": "Avesh Khan",
    "KK Ahmed": "Khaleel Ahmed",
    "M Prasidh Krishna": "Prasidh Krishna",
    "Umran Malik": "Umran Malik",
    "Mayank Yadav": "Mayank Yadav",
    "Harshit Rana": "Harshit Rana",
}

COUNTRY_OVERRIDE = {
    "Rashid Khan": "Afghanistan",
    "Mohammad Nabi": "Afghanistan",
    "Noor Ahmad": "Afghanistan",
    "Mujeeb Ur Rahman": "Afghanistan",
    "Rahmanullah Gurbaz": "Afghanistan",
    "Naveen-ul-Haq": "Afghanistan",
    "Fazalhaq Farooqi": "Afghanistan",
    "SP Narine": "West Indies",
    "AD Russell": "West Indies",
    "KA Pollard": "West Indies",
    "DJ Bravo": "West Indies",
    "CH Gayle": "West Indies",
    "N Pooran": "West Indies",
    "SO Hetmyer": "West Indies",
    "AB de Villiers": "South Africa",
    "F du Plessis": "South Africa",
    "Q de Kock": "South Africa",
    "K Rabada": "South Africa",
    "A Nortje": "South Africa",
    "H Klaasen": "South Africa",
    "DA Miller": "South Africa",
    "DW Steyn": "South Africa",
    "Imran Tahir": "South Africa",
    "JC Buttler": "England",
    "BA Stokes": "England",
    "JM Bairstow": "England",
    "SM Curran": "England",
    "LS Livingstone": "England",
    "PD Salt": "England",
    "JC Archer": "England",
    "DA Warner": "Australia",
    "SPD Smith": "Australia",
    "GJ Maxwell": "Australia",
    "PJ Cummins": "Australia",
    "MA Starc": "Australia",
    "JR Hazlewood": "Australia",
    "TM Head": "Australia",
    "MP Stoinis": "Australia",
    "MR Marsh": "Australia",
    "SR Watson": "Australia",
    "AC Gilchrist": "Australia",
    "SK Warne": "Australia",
    "RT Ponting": "Australia",
    "KS Williamson": "New Zealand",
    "TA Boult": "New Zealand",
    "BB McCullum": "New Zealand",
    "DP Conway": "New Zealand",
    "R Ravindra": "New Zealand",
    "SL Malinga": "Sri Lanka",
    "M Muralitharan": "Sri Lanka",
    "KC Sangakkara": "Sri Lanka",
    "PWH de Silva": "Sri Lanka",
    "M Pathirana": "Sri Lanka",
    "Shakib Al Hasan": "Bangladesh",
    "Mustafizur Rahman": "Bangladesh",
    "Wasim Akram": "Pakistan",
    "Shoaib Akhtar": "Pakistan",
    "Shahid Afridi": "Pakistan",
    "Babar Azam": "Pakistan",
    "Shaheen Shah Afridi": "Pakistan",
}

KNOWN_KEEPERS = {
    "MS Dhoni", "RR Pant", "SV Samson", "Ishan Kishan", "KD Karthik", "WP Saha",
    "KL Rahul", "JC Buttler", "Q de Kock", "H Klaasen", "N Pooran", "PD Salt",
    "JM Bairstow", "KC Sangakkara", "AC Gilchrist", "BB McCullum", "Mohammad Rizwan",
    "Mushfiqur Rahim", "DP Conway", "PA Patel", "NV Ojha", "MV Boucher", "JM Sharma",
    "Dhruv Jurel", "Jitesh Sharma", "Rahmanullah Gurbaz", "MS Wade", "AT Carey",
    "JP Inglis", "DJ Jacobs", "T Stubbs", "RD Rickelton", "PR Prabhsimran Singh",
}

SPIN_BOWLERS = {
    "R Ashwin", "YS Chahal", "RA Jadeja", "SP Narine", "Rashid Khan", "Kuldeep Yadav",
    "AR Patel", "Harbhajan Singh", "A Kumble", "SK Warne", "M Muralitharan", "Imran Tahir",
    "PP Chawla", "A Mishra", "CV Varun", "Ravi Bishnoi", "Washington Sundar", "KH Pandya",
    "Noor Ahmad", "Mujeeb Ur Rahman", "PWH de Silva", "MJ Santner", "DL Vettori",
    "Shakib Al Hasan", "Shahid Afridi", "Saeed Ajmal", "Mohammad Nabi", "M Theekshana",
    "A Zampa", "AU Rashid", "MM Ali", "R Sai Kishore", "Suyash Sharma", "M Markande",
    "K Gowtham", "J Yadav", "Iqbal Abdulla", "P Negi", "Bipul Sharma", "PV Tambe",
    "GB Hogg", "NM Lyon", "GP Swann", "S Badree", "T Shamsi", "KA Maharaj", "S Nadeem",
    "RD Chahar", "GJ Maxwell", "LS Livingstone", "R Parag",
}

FAST_BOWLERS = {
    "JJ Bumrah", "SL Malinga", "B Kumar", "Mohammed Shami", "Mohammed Siraj", "Arshdeep Singh",
    "DJ Bravo", "Z Khan", "A Nehra", "PJ Cummins", "MA Starc", "JR Hazlewood", "K Rabada",
    "A Nortje", "TA Boult", "TG Southee", "DW Steyn", "M Morkel", "SM Pollock", "B Lee",
    "GD McGrath", "MG Johnson", "JC Archer", "SM Curran", "Shaheen Shah Afridi", "Shoaib Akhtar",
    "Wasim Akram", "Waqar Younis", "Mustafizur Rahman", "HV Patel", "SN Thakur", "UT Yadav",
    "I Sharma", "MM Sharma", "DL Chahar", "T Natarajan", "Avesh Khan", "KK Ahmed",
    "M Prasidh Krishna", "Umran Malik", "Mayank Yadav", "Harshit Rana", "M Pathirana",
    "LH Ferguson", "NT Ellis", "SH Johnson", "RP Meredith", "AJ Tye", "KW Richardson",
    "M Jansen", "G Coetzee", "L Ngidi", "T Curran", "CJ Jordan", "MA Wood", "RJW Topley",
    "AS Joseph", "JO Holder", "OC McCoy", "R Shepherd", "AD Russell", "HH Pandya",
    "SR Watson", "IK Pathan", "KA Pollard", "BA Stokes", "JH Kallis", "A Flintoff",
    "N Burger", "Mukesh Kumar", "Akash Deep", "Tushar Deshpande", "Yash Dayal",
    "Mohsin Khan", "Sandeep Sharma", "JD Unadkat", "VR Aaron", "RP Singh", "S Sreesanth",
    "P Kumar", "R Vinay Kumar", "DS Kulkarni", "S Kaul", "Navdeep Saini", "Shivam Mavi",
    "KL Nagarkoti", "K Kartikeya",
}

EXCLUDED_TEAMS = {"ICC World XI", "Asia XI", "Africa XI", "World-XI", "Rest of World"}


def new_stat():
    return {
        "matches": set(),
        "innings_bat": set(),
        "runs": 0,
        "balls_faced": 0,
        "outs": 0,
        "fours": 0,
        "sixes": 0,
        "match_runs": defaultdict(int),
        "wickets": 0,
        "balls_bowled": 0,
        "runs_conceded": 0,
        "dot_balls": 0,
        "catches": 0,
        "stumpings": 0,
    }


def load_people():
    people = {}
    with open(os.path.join(CRICSHEET_DIR, "people.csv"), newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            people[row["identifier"]] = {
                "name": row["name"],
                "unique_name": row["unique_name"],
                "key_cricinfo": row.get("key_cricinfo") or None,
            }
    return people


def process_zip(zip_path, format_label, is_international, stats_by_player, player_countries, player_years, min_year=2000):
    print(f"Processing {zip_path} ({format_label})...")
    with zipfile.ZipFile(zip_path) as z:
        info_files = [n for n in z.namelist() if n.endswith("_info.csv")]
        for info_name in info_files:
            match_id = info_name.replace("_info.csv", "")
            info_text = z.read(info_name).decode("utf-8", errors="replace")
            year = None
            gender = "male"
            name_to_pid = {}
            player_team_in_match = {}
            for line in info_text.splitlines():
                parts = next(csv.reader([line]))
                if len(parts) < 3 or parts[0] != "info":
                    continue
                key = parts[1]
                if key == "date":
                    try:
                        y = int(parts[2][:4])
                        year = y if year is None else min(year, y)
                    except ValueError:
                        pass
                elif key == "season" and year is None:
                    try:
                        year = int(parts[2][:4])
                    except ValueError:
                        pass
                elif key == "gender":
                    gender = parts[2].lower()
                elif key == "player" and len(parts) >= 4:
                    player_team_in_match[parts[3]] = parts[2]
                elif key == "registry" and len(parts) >= 5 and parts[2] == "people":
                    name_to_pid[parts[3]] = parts[4]

            if gender != "male" or year is None or year < min_year:
                continue

            for pname, pid in name_to_pid.items():
                if is_international and pname in player_team_in_match:
                    tname = player_team_in_match[pname]
                    if tname not in EXCLUDED_TEAMS:
                        norm = (
                            "USA" if tname == "United States of America"
                            else ("UAE" if tname == "United Arab Emirates" else tname)
                        )
                        player_countries[pid][norm] += 1
                stats_by_player[pid][format_label]["matches"].add(match_id)
                player_years[pid].add(year)

            ball_file = f"{match_id}.csv"
            if ball_file not in z.namelist():
                continue

            ball_text = z.read(ball_file).decode("utf-8", errors="replace")
            reader = csv.DictReader(io.StringIO(ball_text))
            for row in reader:
                striker = row.get("striker", "")
                bowler = row.get("bowler", "")
                pid_bat = name_to_pid.get(striker)
                pid_bowl = name_to_pid.get(bowler)

                runs_off_bat = int(row.get("runs_off_bat") or 0)
                wides = int(row.get("wides") or 0)
                noballs = int(row.get("noballs") or 0)
                wicket_type = (row.get("wicket_type") or "").strip()
                dismissed = (row.get("player_dismissed") or "").strip()
                fielder_1 = (row.get("fielder_1") or "").strip()

                if pid_bat:
                    st = stats_by_player[pid_bat][format_label]
                    st["matches"].add(match_id)
                    st["innings_bat"].add(f"{match_id}_{row.get('innings','')}")
                    st["runs"] += runs_off_bat
                    st["match_runs"][match_id] += runs_off_bat
                    if wides == 0:
                        st["balls_faced"] += 1
                    if runs_off_bat == 4:
                        st["fours"] += 1
                    elif runs_off_bat == 6:
                        st["sixes"] += 1
                    player_years[pid_bat].add(year)

                if dismissed and dismissed in name_to_pid:
                    pid_out = name_to_pid[dismissed]
                    if wicket_type not in ("retired hurt", "retired not out", ""):
                        stats_by_player[pid_out][format_label]["outs"] += 1

                if pid_bowl:
                    st = stats_by_player[pid_bowl][format_label]
                    st["matches"].add(match_id)
                    is_legal = (wides == 0 and noballs == 0)
                    if is_legal:
                        st["balls_bowled"] += 1
                    conceded = runs_off_bat + wides + noballs
                    st["runs_conceded"] += conceded
                    if is_legal and runs_off_bat == 0 and wides == 0 and noballs == 0:
                        st["dot_balls"] += 1
                    if wicket_type in ("bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"):
                        st["wickets"] += 1
                    player_years[pid_bowl].add(year)

                if fielder_1 and fielder_1 in name_to_pid:
                    pid_f = name_to_pid[fielder_1]
                    if wicket_type in ("caught", "caught and bowled"):
                        stats_by_player[pid_f][format_label]["catches"] += 1
                    elif wicket_type == "stumped":
                        stats_by_player[pid_f][format_label]["stumpings"] += 1


def finalize_format_stat(raw, format_label, competition_label):
    matches = len(raw["matches"])
    if matches == 0:
        return None
    innings = len(raw["innings_bat"])
    runs = raw["runs"]
    balls_faced = raw["balls_faced"]
    outs = raw["outs"]
    not_outs = max(0, innings - outs) if innings > 0 else None

    bat_avg = round(runs / outs, 2) if outs > 0 else None
    sr = round((runs * 100.0) / balls_faced, 2) if balls_faced > 0 else None
    fifties = sum(1 for r in raw["match_runs"].values() if 50 <= r < 100)
    hundreds = sum(1 for r in raw["match_runs"].values() if r >= 100)

    wickets = raw["wickets"]
    balls_bowled = raw["balls_bowled"]
    runs_conceded = raw["runs_conceded"]
    bowl_avg = round(runs_conceded / wickets, 2) if wickets > 0 else None
    economy = round((runs_conceded * 6.0) / balls_bowled, 2) if balls_bowled > 0 else None
    bowl_sr = round(balls_bowled / wickets, 2) if wickets > 0 else None
    dot_pct = round((raw["dot_balls"] * 100.0) / balls_bowled, 2) if balls_bowled > 0 else None

    return {
        "format": format_label,
        "competition": competition_label,
        "matches": matches,
        "innings": innings if innings > 0 else None,
        "runs": runs if innings > 0 else None,
        "not_outs": not_outs,
        "balls_faced": balls_faced if balls_faced > 0 else None,
        "batting_average": bat_avg,
        "strike_rate": sr,
        "fours": raw["fours"] if innings > 0 else None,
        "sixes": raw["sixes"] if innings > 0 else None,
        "fifties": fifties if innings > 0 else None,
        "hundreds": hundreds if innings > 0 else None,
        "wickets": wickets if balls_bowled > 0 else None,
        "balls_bowled": balls_bowled if balls_bowled > 0 else None,
        "runs_conceded": runs_conceded if balls_bowled > 0 else None,
        "bowling_average": bowl_avg,
        "economy": economy,
        "bowling_strike_rate": bowl_sr,
        "dot_ball_pct": dot_pct,
        "catches": raw["catches"],
        "stumpings": raw["stumpings"],
    }


def classify_role(short_name, tot_runs, tot_balls_faced, tot_wickets, tot_balls_bowled, tot_stumpings):
    if short_name in KNOWN_KEEPERS or tot_stumpings >= 3:
        return "Wicketkeeper", "Batter"

    has_meaningful_bat = tot_runs >= 450 and tot_balls_faced >= 350
    has_meaningful_bowl = tot_wickets >= 25 and tot_balls_bowled >= 360

    if has_meaningful_bat and has_meaningful_bowl and (
        tot_balls_bowled >= tot_balls_faced * 0.25 or (tot_wickets >= 40 and tot_runs >= 1000)
    ):
        sec = "Spin Bowler" if short_name in SPIN_BOWLERS else ("Fast Bowler" if short_name in FAST_BOWLERS else "Batter")
        return "All-Rounder", sec

    is_primary_bowler = tot_wickets >= 12 and (
        tot_balls_bowled >= tot_balls_faced * 0.55 or tot_runs < tot_wickets * 20
    )
    if is_primary_bowler:
        if short_name in SPIN_BOWLERS:
            role = "Spin Bowler"
        elif short_name in FAST_BOWLERS:
            role = "Fast Bowler"
        else:
            role = "Bowler"
        sec = "All-Rounder" if tot_runs >= 400 and tot_wickets >= 30 else None
        return role, sec

    sec = "Spin Bowler" if (tot_wickets >= 15 and short_name in SPIN_BOWLERS) else ("Wicketkeeper" if tot_stumpings > 0 else None)
    return "Batter", sec


FULL_MEMBERS = {
    "India", "Australia", "England", "South Africa", "New Zealand", "Pakistan",
    "Sri Lanka", "West Indies", "Bangladesh", "Afghanistan", "Zimbabwe", "Ireland",
}


def main():
    people = load_people()
    stats_by_player = defaultdict(lambda: defaultdict(new_stat))
    player_countries = defaultdict(lambda: defaultdict(int))
    player_years = defaultdict(set)

    process_zip(os.path.join(CRICSHEET_DIR, "ipl_csv2.zip"), "IPL", False, stats_by_player, player_countries, player_years, 2008)
    process_zip(os.path.join(CRICSHEET_DIR, "t20s_male_csv2.zip"), "T20I", True, stats_by_player, player_countries, player_years, 2005)
    process_zip(os.path.join(CRICSHEET_DIR, "bbl_male_csv2.zip"), "Domestic T20", False, stats_by_player, player_countries, player_years, 2011)
    process_zip(os.path.join(CRICSHEET_DIR, "odis_male_csv2.zip"), "ODI", True, stats_by_player, player_countries, player_years, 2000)

    candidates = []
    for pid, fmt_map in stats_by_player.items():
        ipl_m = len(fmt_map["IPL"]["matches"])
        t20i_m = len(fmt_map["T20I"]["matches"])
        bbl_m = len(fmt_map["Domestic T20"]["matches"])
        odi_m = len(fmt_map["ODI"]["matches"])
        c_counts = player_countries.get(pid)
        c_guess = max(c_counts.items(), key=lambda x: x[1])[0] if c_counts else "India"
        is_fm = c_guess in FULL_MEMBERS or ipl_m > 0 or bbl_m > 0

        if not is_fm and ipl_m == 0:
            continue
        if ipl_m >= 1 or t20i_m >= 10 or odi_m >= 20 or bbl_m >= 15:
            score = ipl_m * 6 + t20i_m * 2.5 + bbl_m * 1.5 + odi_m * 1.2
            candidates.append((score, pid))

    candidates.sort(reverse=True)
    selected = candidates[:1150]
    print(f"Total qualified candidates: {len(candidates)}, selected: {len(selected)}")

    output_players = []
    for _, pid in selected:
        pinfo = people.get(pid, {"name": pid, "unique_name": pid})
        short_name = pinfo["name"]
        display_name = FULL_NAME_MAP.get(short_name, pinfo["unique_name"] or short_name)

        if short_name in COUNTRY_OVERRIDE:
            country = COUNTRY_OVERRIDE[short_name]
        else:
            c_counts = player_countries.get(pid)
            if c_counts:
                country = max(c_counts.items(), key=lambda x: x[1])[0]
            elif len(stats_by_player[pid]["IPL"]["matches"]) > 0 and len(stats_by_player[pid]["Domestic T20"]["matches"]) == 0:
                country = "India"
            elif len(stats_by_player[pid]["Domestic T20"]["matches"]) > 0:
                country = "Australia"
            else:
                country = "Unknown"

        years = player_years.get(pid, set())
        career_start = min(years) if years else None
        career_end = max(years) if years else None
        status = "Active" if (career_end is not None and career_end >= 2024) else "Retired"

        fmt_stats = []
        tot_runs = tot_balls_faced = tot_wickets = tot_balls_bowled = tot_stumpings = 0

        for fmt, comp in [
            ("IPL", "Indian Premier League"),
            ("T20I", "Men's T20 Internationals"),
            ("Domestic T20", "Big Bash League"),
            ("ODI", "Men's ODI Internationals (2000+)"),
        ]:
            raw = stats_by_player[pid][fmt]
            s = finalize_format_stat(raw, fmt, comp)
            if s:
                fmt_stats.append(s)
                tot_runs += raw["runs"]
                tot_balls_faced += raw["balls_faced"]
                tot_wickets += raw["wickets"]
                tot_balls_bowled += raw["balls_bowled"]
                tot_stumpings += raw["stumpings"]

        primary_role, secondary_role = classify_role(
            short_name, tot_runs, tot_balls_faced, tot_wickets, tot_balls_bowled, tot_stumpings
        )

        ipl_m = len(stats_by_player[pid]["IPL"]["matches"])
        t20i_m = len(stats_by_player[pid]["T20I"]["matches"])
        odi_m = len(stats_by_player[pid]["ODI"]["matches"])
        total_m = ipl_m + t20i_m + odi_m
        if ipl_m >= 100 or total_m >= 180:
            base_price = 2.00
        elif ipl_m >= 50 or total_m >= 100:
            base_price = 1.50
        elif ipl_m >= 25 or total_m >= 50:
            base_price = 1.00
        elif ipl_m >= 10 or total_m >= 20:
            base_price = 0.50
        else:
            base_price = 0.25

        output_players.append({
            "external_id": f"CRIC-{pid}",
            "name": display_name,
            "short_name": short_name,
            "country": country,
            "primary_role": primary_role,
            "secondary_role": secondary_role,
            "batting_style": None,
            "bowling_style": None,
            "career_start": career_start,
            "career_end": career_end,
            "status": status,
            "image_url": None,
            "base_price": base_price,
            "data_source": "Cricsheet Ball-by-Ball (IPL, T20I, BBL, ODI 2000+)",
            "stats": fmt_stats,
        })

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as out:
        json.dump(output_players, out, indent=2)
    print(f"Wrote {len(output_players)} players to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
