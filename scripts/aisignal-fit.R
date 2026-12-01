# Fit the optional AI-signal logistic model (core/aisignal.js) from a labelled corpus.
# Base R only (stats, utils); no packages to install. Writes data/aisignal-coefficients.json.
#
# Input: a CSV made by scripts/aisignal-features.js, one row per text, with columns
#   id, label (1 = generated, 0 = human), group (for example human_native, human_nonnative, generated),
#   and the feature columns (stock, dashes, notBut, triads, openers, closers, cv, burstiness[, perplexity]).
# Usage: Rscript scripts/aisignal-fit.R features.csv "short description of the corpus" [out.json]
#
# Reports: AUC on a held-out 30% split (rank formula, no package), and the false-positive rate on human-written
# academic text by non-native authors (group human_nonnative) at the threshold that gives a 5% false-positive
# rate on all human texts in the training split, and at 0.5. The model is a diagnostic; never an optimisation target.
args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 2) stop("Usage: Rscript scripts/aisignal-fit.R features.csv \"corpus description\" [out.json]")
out <- if (length(args) >= 3) args[3] else "data/aisignal-coefficients.json"
d <- read.csv(args[1], stringsAsFactors = FALSE)
feats <- intersect(c("stock", "dashes", "notBut", "triads", "openers", "closers", "cv", "burstiness", "perplexity"), names(d))
feats <- feats[sapply(feats, function(f) all(!is.na(d[[f]])))]
stopifnot(all(d$label %in% c(0, 1)), length(feats) >= 2, sum(d$label == 0) >= 20, sum(d$label == 1) >= 20)
set.seed(20261201)
test <- unlist(lapply(split(seq_len(nrow(d)), paste(d$label, d$group)), function(i) i[sample.int(length(i)) <= round(0.3 * length(i))]))
tr <- d[-test, ]; te <- d[test, ]
m <- glm(reformulate(feats, "label"), data = tr, family = binomial())
p_te <- predict(m, te, type = "response"); p_tr <- predict(m, tr, type = "response")
auc <- function(p, y) { r <- rank(p); n1 <- sum(y == 1); n0 <- sum(y == 0); (sum(r[y == 1]) - n1 * (n1 + 1) / 2) / (n1 * n0) }
thr <- unname(quantile(p_tr[tr$label == 0], 0.95, type = 7))
nn <- te$group == "human_nonnative"
fpr <- function(t) if (any(nn)) mean(p_te[nn] >= t) else NA
num <- function(x) if (is.na(x)) "null" else format(signif(x, 6), scientific = FALSE)
co <- coef(m)
json <- paste0("{\n",
  ' "fitted": "', format(Sys.Date()), '",\n',
  ' "r_version": "', R.version.string, '",\n',
  ' "packages": "base R stats ', as.character(packageVersion("stats")), '",\n',
  ' "data_description": ', deparse(args[2]), ',\n',
  ' "n": {"train": ', nrow(tr), ', "test": ', nrow(te), ', "human_test": ', sum(te$label == 0), ', "generated_test": ', sum(te$label == 1), ', "human_nonnative_test": ', sum(nn), '},\n',
  ' "features": [', paste0('"', feats, '"', collapse = ", "), '],\n',
  ' "coefficients": {', paste0('"', names(co), '": ', sapply(co, num), collapse = ", "), '},\n',
  ' "auc": ', num(auc(p_te, te$label)), ',\n',
  ' "threshold_5pct_fpr_train": ', num(thr), ',\n',
  ' "fpr_human_nonnative": {"at_threshold_5pct": ', num(fpr(thr)), ', "at_0.5": ', num(fpr(0.5)), '},\n',
  ' "use": "Diagnostic only. Flags passages the author may want to rewrite himself. Never an optimisation target; not proof of authorship."\n}\n')
writeLines(json, out)
cat(json)
