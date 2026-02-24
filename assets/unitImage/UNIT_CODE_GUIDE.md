# Unit Code Guide

## Code Structure
- rank_code(3) + element_code(3) + serial(5)
- Example: `00110000001`

## Rank Code
- 001 = N
- 002 = R
- 003 = SR
- 004 = SSR
- 005 = UR
- 006 = LR

## Element Code
- 100 = 불 (fire)
- 200 = 얼음 (ice)
- 300 = 바람 (wind)
- 400 = 땅 (earth)
- 500 = 빛 (light)
- 600 = 어둠 (dark)

## Folder Pattern
- `assets/unitImage/unitLibrary/{rank_code}/{element_code}/{serial}/idle`
- `assets/unitImage/unitLibrary/{rank_code}/{element_code}/{serial}/attack`

## Current Capacity
- 6 ranks x 6 elements x 5 units = 180 unit slots
