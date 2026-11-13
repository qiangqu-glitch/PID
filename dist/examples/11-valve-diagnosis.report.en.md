# Valve stiction versus periodic load

Evidence: synthetic; no plant or vendor-block validation.

The main CSV passes sinusoidal OP through a simplified deadband valve. A companion CSV tracks OP at the valve but adds a periodic load, demonstrating that similar-looking PV can have different causes.

Map measured valve position and compare it with command before retuning. Project S=3,J=1 demonstrates simulator configuration; it is not claimed to be uniquely identified from this CSV.

## Lambda / ISA expected values (seconds)

- lKc: 2.00000000000
- lTi: 20.0000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 11-valve-diagnosis.project.json; CSV: 11-valve-diagnosis.csv

As-found, vendor verification, field observations and approval: pending.

Do not diagnose stiction from PV/OP shape alone while ignoring periodic upstream load.

Teaching settings are not plant download approval.
