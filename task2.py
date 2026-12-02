import os
import sys
import csv
import json
import subprocess

SKIP_FOLDERS = ["node_modules", ".git", "out", "dist"]


def count_files(repo_path):
    total = 0
    ts_count = 0
    for root, folders, files in os.walk(repo_path):
        folders[:] = [f for f in folders if f not in SKIP_FOLDERS]
        for name in files:
            total = total + 1
            if name.endswith(".ts") or name.endswith(".tsx"):
                ts_count = ts_count + 1
    return total, ts_count


def run(command, repo_path):
    try:
        result = subprocess.run(command, cwd=repo_path, shell=True, capture_output=True, text=True, timeout=300,
                                stdin=subprocess.DEVNULL)
        return result.returncode == 0
    except subprocess.TimeoutExpired:
        return False


def is_runnable(repo_path):
    # runnable = dependencies install and the TypeScript code compiles
    if not os.path.exists(os.path.join(repo_path, "package.json")):
        return False
    if not run("npm install --no-audit --no-fund --ignore-scripts", repo_path):
        return False
    # runnable if one of these works: npm run build, npm run compile (not watch mode), tsc
    try:
        scripts = json.load(open(os.path.join(repo_path, "package.json"))).get("scripts", {})
    except ValueError:
        scripts = {}   # broken package.json
    if "build" in scripts and run("npm run build", repo_path):
        return True
    if "compile" in scripts and "watch" not in scripts["compile"] and run("npm run compile", repo_path):
        return True
    # --no: use the repo's own tsc, never download one
    return run("npx --no -- tsc -p . --outDir out", repo_path)


def check_repo(repo_path):
    total, ts_count = count_files(repo_path)
    percent = round(ts_count * 100 / total, 2) if total > 0 else 0
    is_ts = percent >= 5
    runnable = is_ts and is_runnable(repo_path)
    print(os.path.basename(repo_path), "TS files:", ts_count, "/", total, "=", percent, "% runnable:", runnable)
    return [os.path.basename(repo_path), total, ts_count, percent, "Y" if is_ts else "N", "Y" if runnable else "N"]


if __name__ == '__main__':
    data_folder = sys.argv[1] if len(sys.argv) > 1 else "data"

    rows = []
    for repo in sorted(os.listdir(data_folder)):
        if os.path.isdir(os.path.join(data_folder, repo)):
            rows.append(check_repo(os.path.join(data_folder, repo)))
    runnable_repos = [row[0] for row in rows if row[5] == "Y"]

    output = open("task2_results.csv", "w", newline="")
    writer = csv.writer(output)
    writer.writerow(["Repository", "TotalFiles", "TypeScriptFiles", "TypeScriptPercent", "IsTypeScript", "Runnable"])
    writer.writerows(rows)
    output.close()

    output = open("RUNNABLE.md", "w")
    output.write("# Runnable Repositories\n\n")
    for repo in runnable_repos:
        output.write("- " + repo + "\n")
    output.close()

    print("Runnable repositories:", len(runnable_repos))
