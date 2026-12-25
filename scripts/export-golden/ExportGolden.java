import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;

import poker.core.Card;
import poker.core.HandEvaluator;
import poker.engine.Positions;
import poker.math.BoardTexture;
import poker.math.Combos;
import poker.math.EquityCalculator;
import poker.math.EquityResult;
import poker.math.EvMath;
import poker.math.HandFeatures;
import poker.math.HandSpec;
import poker.math.HandStrength;
import poker.math.Range;
import poker.strategy.PreflopCharts;

/**
 * Read-only exporter that dumps precomputed HandStrength data and golden parity
 * vectors from the Java CardGame engine for verification of @holdem/poker-engine.
 */
public final class ExportGolden {

    public static void main(String[] args) throws IOException {
        if (args.length < 2) {
            System.err.println("Usage: ExportGolden <handStrengthData.ts> <golden.json>");
            System.exit(1);
        }
        Path hsOut = Path.of(args[0]);
        Path jsonOut = Path.of(args[1]);
        Files.createDirectories(hsOut.getParent());
        Files.createDirectories(jsonOut.getParent());

        exportHandStrength(hsOut);
        exportGoldenJson(jsonOut);
        System.out.println("Exported " + hsOut + " and " + jsonOut);
    }

    private static void exportHandStrength(Path out) throws IOException {
        double[] eq1 = new double[Combos.CLASSES];
        double[] eq3 = new double[Combos.CLASSES];
        double[] pct = new double[Combos.CLASSES];
        for (int c = 0; c < Combos.CLASSES; c++) {
            eq1[c] = HandStrength.equityVsRandom(c);
            eq3[c] = HandStrength.equityVsThree(c);
            pct[c] = HandStrength.percentile(c);
        }
        int[] order = HandStrength.order();

        StringBuilder sb = new StringBuilder();
        sb.append("// Auto-generated from Java CardGame HandStrength (seed 20261218L). Do not edit manually.\n\n");
        appendNumberArray(sb, "HAND_STRENGTH_EQ1", eq1);
        appendNumberArray(sb, "HAND_STRENGTH_EQ3", eq3);
        appendIntArray(sb, "HAND_STRENGTH_ORDER", order);
        appendNumberArray(sb, "HAND_STRENGTH_PERCENTILE", pct);
        Files.writeString(out, sb.toString(), StandardCharsets.UTF_8);
    }

    private static void appendNumberArray(StringBuilder sb, String name, double[] arr) {
        sb.append("export const ").append(name).append(": readonly number[] = [\n");
        for (int i = 0; i < arr.length; i++) {
            if (i % 6 == 0) {
                sb.append("  ");
            }
            sb.append(Double.toString(arr[i]));
            if (i < arr.length - 1) {
                sb.append(", ");
            }
            if ((i + 1) % 6 == 0 || i == arr.length - 1) {
                sb.append('\n');
            }
        }
        sb.append("];\n\n");
    }

    private static void appendIntArray(StringBuilder sb, String name, int[] arr) {
        sb.append("export const ").append(name).append(": readonly number[] = [\n");
        for (int i = 0; i < arr.length; i++) {
            if (i % 13 == 0) {
                sb.append("  ");
            }
            sb.append(arr[i]);
            if (i < arr.length - 1) {
                sb.append(", ");
            }
            if ((i + 1) % 13 == 0 || i == arr.length - 1) {
                sb.append('\n');
            }
        }
        sb.append("];\n\n");
    }

    private static void exportGoldenJson(Path out) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("{\n");

        // 1. HandEvaluator (32 cases across 5/6/7 cards and all 9 categories)
        String[] evalHands = {
            "AsKsQsJsTs2d3c", // Royal Flush
            "As2s3s4s5sKdQh", // Steel Wheel (SF 5-high)
            "9h8h7h6h5h2c3d", // SF 9-high
            "AhAdAcAsKdQhJc", // Quads A, K kicker
            "2h2d2c2s3d4h5c", // Quads 2, 5 kicker
            "KhKdKc2s2dAhQs", // FH KKK22
            "KhKdKc3s3d3hQs", // Two trips -> KKK33
            "AsAhAd2s2d2cKs", // AAA22
            "Ah9h7h4h2hKsQd", // Flush A-high
            "KcJc9c7c5c3c2d", // 6-card flush
            "9s8d7h6c5s2d3c", // Straight 9-high
            "As2d3h4c5sKdQh", // Wheel straight
            "TsJdQhKcAs2d3c", // Broadway straight
            "7s7d7hAsKdQc2h", // Trips 7, AK kickers
            "7s7d7hKsQdJc2h", // Trips 7, KQ kickers
            "AsAdKhKdQsJc2h", // Two pair AAKKQ
            "AsAd2c2d3s3h4c", // Three pairs -> AA334
            "AhAc3c3d4h2s2h", // Three pairs alt order -> AA334
            "AsAdKhQcJs9d2h", // Pair A, KQJ
            "AsAdKhQcJs8d2h", // Pair A, KQJ (same top 5)
            "KsKdQhJcTs9d2h", // Pair K
            "AsKdQhJc9s4d2h", // High card A K Q J 9
            "AsKdQhJc8s4d2h", // High card A K Q J 8
            "7c5d3h2s4c",     // 5-card High card
            "AsKsQsJsTs",     // 5-card Royal flush
            "As2s3s4s5s",     // 5-card Steel wheel
            "2c3d4h5s6c7d",   // 6-card straight 7-high
            "AcKdQhJc9s8d",   // 6-card high card
            "2h2d5c5s9hKdAc", // Two pair 5522A
            "QhQdQcJhJdJs9s", // Two trips Q/J
            "3h3d3c3sAcAdAs", // Quads 3 + trips A -> quads 3, A kicker
            "6s7s8s9sTsJsQs"  // 7-card SF Q-high
        };
        sb.append("  \"handEvaluator\": [\n");
        for (int i = 0; i < evalHands.length; i++) {
            int v = HandEvaluator.evaluate(Card.parseList(evalHands[i]));
            sb.append(String.format(Locale.ROOT,
                    "    { \"cards\": %s, \"value\": %d, \"category\": %d, \"description\": %s }%s\n",
                    q(evalHands[i]), v, HandEvaluator.category(v), q(HandEvaluator.describe(v)),
                    i < evalHands.length - 1 ? "," : ""));
        }
        sb.append("  ],\n");

        // 2. Ranges
        String[] rangeInputs = {
            "AA", "QQ+, AKs", "A5s-A2s", "T9s:0.5", "top20%", "random",
            "22-66, KQo:50%", "AsKh", "AK", "JTs+, QJs", "22+, A2s+, K9o+",
            "AQs:0.25, AJs:0.75", "10%", "K9s-K6s", "1010+, A10s+"
        };
        sb.append("  \"ranges\": [\n");
        for (int i = 0; i < rangeInputs.length; i++) {
            Range r = Range.parse(rangeInputs[i]);
            sb.append(String.format(Locale.ROOT,
                    "    { \"input\": %s, \"combos\": %.12f, \"fraction\": %.12f, \"notation\": %s }%s\n",
                    q(rangeInputs[i]), r.combos(), r.fraction(), q(r.toNotation()),
                    i < rangeInputs.length - 1 ? "," : ""));
        }
        sb.append("  ],\n");

        // 3. PreflopCharts (all RFI 2..9 + selected VS_OPEN, VS_3BET, VS_4BET)
        sb.append("  \"preflopCharts\": [\n");
        boolean firstChart = true;
        for (int n = 2; n <= 9; n++) {
            for (String pos : Positions.names(n)) {
                if ("BB".equals(pos)) {
                    continue;
                }
                if (!firstChart) {
                    sb.append(",\n");
                }
                firstChart = false;
                PreflopCharts.Chart c = PreflopCharts.rfiChart(n, pos);
                sb.append(chartJson(n, pos, null, "RFI", c));
            }
        }
        String[][] vsOpenSpots = {
            {"6", "BB", "BTN"},
            {"6", "BB", "UTG"},
            {"6", "SB", "BTN"},
            {"6", "BTN", "CO"},
            {"6", "CO", "HJ"},
            {"2", "BB", "BTN"},
            {"9", "BB", "UTG"},
            {"9", "BTN", "LJ"}
        };
        for (String[] sp : vsOpenSpots) {
            int n = Integer.parseInt(sp[0]);
            PreflopCharts.Chart c = PreflopCharts.vsOpenChart(n, sp[1], sp[2]);
            sb.append(",\n").append(chartJson(n, sp[1], sp[2], "VS_OPEN", c));
        }
        String[][] vs3BetSpots = {
            {"6", "BTN"},
            {"6", "UTG"},
            {"6", "SB"},
            {"9", "UTG"},
            {"2", "BTN"}
        };
        for (String[] sp : vs3BetSpots) {
            int n = Integer.parseInt(sp[0]);
            PreflopCharts.Chart c = PreflopCharts.vs3BetChart(n, sp[1]);
            sb.append(",\n").append(chartJson(n, sp[1], null, "VS_3BET", c));
        }
        sb.append(",\n").append(chartJson(6, "BTN", null, "VS_4BET", PreflopCharts.vs4BetChart()));
        sb.append("\n  ],\n");

        // 4. BoardTexture
        String[] boards = {
            "", "As7d2c", "9s8s2c", "AhKhQh", "JcTc9c", "7h7d2s",
            "5s5d5h", "2c3d4h", "KsJd9h2c", "AsKdQcJhTc", "Qs8s4d2h", "2d2h9cKs7d"
        };
        sb.append("  \"boardTextures\": [\n");
        for (int i = 0; i < boards.length; i++) {
            long bm = boards[i].isEmpty() ? 0L : Card.maskOf(Card.parseList(boards[i]));
            BoardTexture bt = BoardTexture.analyze(bm);
            sb.append(String.format(Locale.ROOT,
                    "    { \"board\": %s, \"cards\": %d, \"paired\": %b, \"tripsOnBoard\": %b, \"maxSuit\": %d, "
                    + "\"flushPossible\": %b, \"flushDrawPossible\": %b, \"straightPossible\": %b, "
                    + "\"connectedness\": %d, \"highRank\": %d, \"wetness\": %d, \"label\": %s, "
                    + "\"suitText\": %s, \"advice\": %s }%s\n",
                    q(boards[i]), bt.cards(), bt.paired(), bt.tripsOnBoard(), bt.maxSuit(),
                    bt.flushPossible(), bt.flushDrawPossible(), bt.straightPossible(),
                    bt.connectedness(), bt.highRank(), bt.wetness(), q(bt.label()),
                    q(bt.suitText()), q(bt.advice()), i < boards.length - 1 ? "," : ""));
        }
        sb.append("  ],\n");

        // 5. HandFeatures
        String[][] hfCases = {
            {"AsKs", ""},
            {"AhAd", ""},
            {"AcKd", ""},
            {"AsTs", "9s8s2c"},
            {"QsTs", "As9s2c"},
            {"JhTh", "9c8d2s"},
            {"AsQd", "KcJd2h"},
            {"KhQh", "7c4d2s"},
            {"AsKs", "QsJs2d"},
            {"AhKd", "Ac7d2s"},
            {"QQ", "Jc8d2s"},
            {"22", "Jc8d7s"},
            {"8h8d", "8c5d2s"},
            {"Ah5h", "As5d2c"},
            {"9s8s", "AsKsQsJsTs"}
        };
        sb.append("  \"handFeatures\": [\n");
        for (int i = 0; i < hfCases.length; i++) {
            String holeStr = hfCases[i][0].equals("QQ") ? "QhQd" : hfCases[i][0].equals("22") ? "2h2d" : hfCases[i][0];
            long hm = Card.maskOf(Card.parseList(holeStr));
            long bm = hfCases[i][1].isEmpty() ? 0L : Card.maskOf(Card.parseList(hfCases[i][1]));
            HandFeatures f = HandFeatures.analyze(hm, bm);
            sb.append(String.format(Locale.ROOT,
                    "    { \"hole\": %s, \"board\": %s, \"value\": %d, \"category\": %d, \"madeHand\": %s, "
                    + "\"flushDraw\": %b, \"nutFlushDraw\": %b, \"oesd\": %b, \"gutshot\": %b, "
                    + "\"overcards\": %b, \"outs\": %d, \"drawText\": %s }%s\n",
                    q(holeStr), q(hfCases[i][1]), f.value(), f.category(), q(f.madeHand()),
                    f.flushDraw(), f.nutFlushDraw(), f.oesd(), f.gutshot(),
                    f.overcards(), f.outs(), q(f.drawText()), i < hfCases.length - 1 ? "," : ""));
        }
        sb.append("  ],\n");

        // 6. Exact Equity
        Object[][] eqCases = {
            {List.of("AsTs", "KdKh"), "9s8s2c", ""},
            {List.of("AhKh", "QcQd"), "Th7h2c", ""},
            {List.of("AsAc", "KhKd", "QsQc"), "Jh8d3s2c", ""},
            {List.of("AsKd", "AcKh"), "QsJd9c2h", ""},
            {List.of("7s6s", "AdAc"), "5s4d9h2s", "3sKc"},
            {List.of("AhAd", "KcKh"), "AsKdQcJh2s", ""}
        };
        sb.append("  \"exactEquity\": [\n");
        for (int i = 0; i < eqCases.length; i++) {
            @SuppressWarnings("unchecked")
            List<String> hands = (List<String>) eqCases[i][0];
            String board = (String) eqCases[i][1];
            String dead = (String) eqCases[i][2];
            List<HandSpec> specs = hands.stream().map(HandSpec::parse).toList();
            long bm = board.isEmpty() ? 0L : Card.maskOf(Card.parseList(board));
            long dm = dead.isEmpty() ? 0L : Card.maskOf(Card.parseList(dead));
            EquityResult r = EquityCalculator.calculate(specs, bm, dm, 1000);
            sb.append("    { \"players\": [");
            for (int p = 0; p < hands.size(); p++) {
                sb.append(q(hands.get(p))).append(p < hands.size() - 1 ? ", " : "");
            }
            sb.append("], \"board\": ").append(q(board))
              .append(", \"dead\": ").append(q(dead))
              .append(", \"samples\": ").append(r.samples())
              .append(", \"exact\": ").append(r.isExact())
              .append(", \"equity\": ").append(dblArr(r, 0))
              .append(", \"win\": ").append(dblArr(r, 1))
              .append(", \"tie\": ").append(dblArr(r, 2))
              .append(" }").append(i < eqCases.length - 1 ? "," : "").append('\n');
        }
        sb.append("  ],\n");

        // 7. EvMath
        sb.append("  \"evMath\": {\n");
        sb.append(String.format(Locale.ROOT, "    \"requiredEquity_50_150\": %.15f,\n", EvMath.requiredEquity(50, 150)));
        sb.append(String.format(Locale.ROOT, "    \"requiredEquity_0_100\": %.15f,\n", EvMath.requiredEquity(0, 100)));
        sb.append(String.format(Locale.ROOT, "    \"mdf_100_50\": %.15f,\n", EvMath.mdf(100, 50)));
        sb.append(String.format(Locale.ROOT, "    \"mdf_100_100\": %.15f,\n", EvMath.mdf(100, 100)));
        sb.append(String.format(Locale.ROOT, "    \"alpha_100_50\": %.15f,\n", EvMath.alpha(100, 50)));
        sb.append(String.format(Locale.ROOT, "    \"bluffShare_100_100\": %.15f,\n", EvMath.bluffShare(100, 100)));
        sb.append(String.format(Locale.ROOT, "    \"bluffShare_100_50\": %.15f,\n", EvMath.bluffShare(100, 50)));
        sb.append(String.format(Locale.ROOT, "    \"valuePerBluff_100_75\": %.15f,\n", EvMath.valuePerBluff(100, 75)));
        sb.append(String.format(Locale.ROOT, "    \"evCall_035_150_50\": %.15f,\n", EvMath.evCall(0.35, 150, 50)));
        sb.append(String.format(Locale.ROOT, "    \"evBet_04_025_10_75_75\": %.15f,\n", EvMath.evBet(0.4, 0.25, 10, 7.5, 7.5)));
        sb.append(String.format(Locale.ROOT, "    \"breakEvenFoldEquity_02_10_75_75\": %.15f,\n", EvMath.breakEvenFoldEquity(0.2, 10, 7.5, 7.5)));
        sb.append(String.format(Locale.ROOT, "    \"spr_97_6\": %.15f,\n", EvMath.spr(97, 6)));
        sb.append(String.format(Locale.ROOT, "    \"geometricFraction_97_6_3\": %.15f,\n", EvMath.geometricFraction(97, 6, 3)));
        sb.append(String.format(Locale.ROOT, "    \"ruleOf2And4_9_2\": %.15f,\n", EvMath.ruleOf2And4(9, 2)));
        sb.append(String.format(Locale.ROOT, "    \"hitProbability_9_47_2\": %.15f\n", EvMath.hitProbability(9, 47, 2)));
        sb.append("  }\n");

        sb.append("}\n");
        Files.writeString(out, sb.toString(), StandardCharsets.UTF_8);
    }

    private static String chartJson(int n, String pos, String opener, String scenario, PreflopCharts.Chart c) {
        return String.format(Locale.ROOT,
                "    { \"players\": %d, \"pos\": %s, \"opener\": %s, \"scenario\": %s, "
                + "\"raiseFreq\": %.12f, \"callFreq\": %.12f, \"foldFreq\": %.12f, "
                + "\"openSizeBb\": %.6f, \"title\": %s }",
                n, q(pos), opener == null ? "null" : q(opener), q(scenario),
                c.raiseFreq(), c.callFreq(), c.foldFreq(), c.openSizeBb(), q(c.title()));
    }

    private static String dblArr(EquityResult r, int kind) {
        StringBuilder sb = new StringBuilder("[");
        for (int p = 0; p < r.players(); p++) {
            double v = kind == 0 ? r.equity(p) : kind == 1 ? r.win(p) : r.tie(p);
            sb.append(String.format(Locale.ROOT, "%.12f", v));
            if (p < r.players() - 1) {
                sb.append(", ");
            }
        }
        return sb.append(']').toString();
    }

    private static String q(String s) {
        if (s == null) {
            return "null";
        }
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            switch (ch) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> sb.append(ch);
            }
        }
        return sb.append('"').toString();
    }
}
