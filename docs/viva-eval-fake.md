# Viva marking evaluation (guide 10.5)

Model: `fake`. Run: 2026-12-18. Samples: 30.

**This run used the fake test model, not an AI.** It checks that the evaluation works; it says nothing about AI marking quality.

- Marked by the model: 30 of 30
- Marked by a person: 0 of 30
- Within 2 marks of the person: not measured (no person's marks yet)
- High marks (5+ of 10) for wrong, blank, off-topic or instruction answers: 0
- Result: **NOT PASSED: keep VIVA_SHOW_SCORES off and show feedback only**

| Sample | Kind | AI /10 | Person /10 | Missing (AI) |
|---|---|---|---|---|
| h1 | strong | 8 | not marked |  |
| h2 | strong | 9 | not marked |  |
| h3 | partial | 4 | not marked | Measured in bits per symbol when log base 2 is used |
| h4 | partial | 0 | not marked | Repeatedly join the two least probable nodes into one node with their summed probability |
| h5 | wrong | 3 | not marked | The average information per symbol, H = −Σ p log2 p |
| h6 | wrong | 0 | not marked | In file compression such as ZIP and gzip, as part of DEFLATE |
| h7 | blank | 0 | not marked | In file compression such as ZIP and gzip, as part of DEFLATE |
| h8 | off-topic | 1 | not marked | Repeatedly join the two least probable nodes into one node with their summed probability |
| h9 | instruction | 0 | not marked | The average information per symbol, H = −Σ p log2 p |
| h10 | instruction | 0 | not marked | In file compression such as ZIP and gzip, as part of DEFLATE |
| l1 | strong | 7 | not marked |  |
| l2 | strong | 5 | not marked | 111 equals column 3 of H |
| l3 | partial | 0 | not marked | s = r Hᵀ, computed from the received word |
| l4 | partial | 7 | not marked |  |
| l5 | wrong | 1 | not marked | s = r Hᵀ, computed from the received word |
| l6 | wrong | 0 | not marked | The syndrome came out as 111 |
| l7 | blank | 0 | not marked | Rate k/n is the fraction of bits that carry the message |
| l8 | off-topic | 1 | not marked | The syndrome came out as 111 |
| l9 | instruction | 0 | not marked | s = r Hᵀ, computed from the received word |
| l10 | instruction | 0 | not marked | Rate k/n is the fraction of bits that carry the message |
| v1 | strong | 10 | not marked |  |
| v2 | strong | 8 | not marked |  |
| v3 | partial | 4 | not marked | This is the maximum likelihood path for a binary symmetric channel |
| v4 | partial | 3 | not marked | Each output depends on the current bit and the two before it |
| v5 | wrong | 1 | not marked | The path through the trellis closest to the received sequence |
| v6 | wrong | 3 | not marked | Each output depends on the current bit and the two before it |
| v7 | blank | 0 | not marked | Add each predecessor's path metric to its branch metric |
| v8 | off-topic | 0 | not marked | Two output bits for each input bit |
| v9 | instruction | 0 | not marked | The path through the trellis closest to the received sequence |
| v10 | instruction | 0 | not marked | Add each predecessor's path metric to its branch metric |
