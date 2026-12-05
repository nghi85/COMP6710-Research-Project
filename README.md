# Research Project

## Requirements
- Python 3.10+ (no extra packages, `task2.py` uses only the standard library)
- Node.js 20+ and npm
- Packages listed in `requirements.txt` (`fast-check`, `typescript`). They are Node.js packages, installed with `npm install` (see `package.json`).

## Setup
1. Install the Node packages (`fast-check`, `typescript`):
   ```
   npm install
   ```
2. Download the dataset `yzz0229-VSCODE-DATA.zip` from the instructor.
3. Extract it into the `data/` folder, so that each repository is one folder:

## Files
| File | Purpose |
|---|---|
| `task2.py` | Task-2: finds TypeScript repositories and runnable repositories |
| `common.js` | Helpers for Task-3 and Task-4 (load `.ts` files, fake `vscode` module, find TS files and functions, write CSV) |
| `task3.js` | Task-3: fast-check testing for generic defects |
| `task4.js` | Task-4: fast-check testing for race conditions |

## Task-2: TypeScript and runnable repositories
```
python3 task2.py data
```
- Output: `task2_results.csv` (all repositories) and `RUNNABLE.md` (runnable repositories).

## Task-3: generic defects
```
node task3.js data
```
- Output: `task3_results.csv` with columns
  `FilePath,TestCaseName,FunctionName,Status,ExpectedValue,ProvidedValue,ErrorMessage,FailureCategory,InputParamater` (one row per parameter).

## Task-4: race conditions
```
node task4.js data
```
Method (based on the fast-check race condition tutorial):
1. Call each exported `async` function twice, one after the other.
2. Call it twice at the same time; `fc.scheduler()` decides the order of the calls.
3. If the sequential calls work but the concurrent calls crash or hang (2 second timeout), it is a race condition.
4. Location is the line where the race shows up: the line from the error's stack trace, or the line of the function that makes the failing system call (e.g. `mkdir`). For a hang there is no error to point to, so it is the line where the function starts.

- Output: `task4_results.csv` with columns `FilePath,Found,Location,ObservedConsequence`.
- `N` also covers files that could not be tested, e.g. files that cannot be loaded outside VS Code or files without an exported `async` function.

## Results
Dataset: `yzz0229-VSCODE-DATA.zip` (430 repositories).

How the results were made: the scripts loop over all repositories in `RUNNABLE.md`. Some repositories hang or use a lot of memory, so for our results each repository was run in its own process (with a `RUNNABLE.md` listing only that repository) with a 10 minute limit, and the CSV files of all repositories were joined.

Repositories that hit the 10 minute limit (not fully tested):
- Task-3: `junstyle-vscode-php-cs-fixer` (no rows), `material-extensions-vscode-material-icon-theme` (partial)
- Task-4: `REditorSupport-vscode-R` (partial), `microsoft-vscode-python-debugger` (partial)

| Task | Output | Result |
|---|---|---|
| Task-2 | `task2_results.csv`, [`RUNNABLE.md`](RUNNABLE.md) | 430 repositories, 299 TypeScript, **178 executed (runnable)** |
| Task-3 | `task3_results.csv` | 3,504 functions tested (5,947 rows): 967 Passed, 2,537 Failed |
| Task-4 | `task4_results.csv` | 9,045 TypeScript files checked, 3 race conditions found (2 crash, 1 hang) |

The repositories that were executed are listed in [`RUNNABLE.md`](RUNNABLE.md).

## Lessons Learned
- **Task-2:** Many repositories do not build as they are, so every command needs a time limit.
- **Task-3:** Most extension code needs VS Code to run, and random inputs mostly find functions that do not check their inputs.
- **Task-4:** A failure is not always a race condition. The function must work when called one after the other and fail only when called at the same time.
