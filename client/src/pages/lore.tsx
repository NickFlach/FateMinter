import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Flame,
  Skull,
  Anchor,
  Swords,
  Sparkles,
} from "lucide-react";
import { motion } from "framer-motion";

export default function Lore() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="container mx-auto px-6 py-6 flex justify-between items-center">
        <Link href="/">
          <Button
            variant="ghost"
            className="text-muted-foreground"
            data-testid="link-back-home"
          >
            <ArrowLeft className="mr-2 w-4 h-4" />
            Back to Harbor
          </Button>
        </Link>
      </header>

      {/* Hero */}
      <div className="container mx-auto px-6 py-12 max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-3 mb-6">
              <Skull className="w-8 h-8 text-primary" />
              <Flame className="w-10 h-10 text-primary" />
              <Skull className="w-8 h-8 text-primary" />
            </div>
            <h1
              className="text-5xl md:text-7xl font-display font-black tracking-tighter mb-4"
              data-testid="text-lore-title"
            >
              THE LORE
            </h1>
            <p className="text-xl text-muted-foreground font-mono">
              Chronicles of Digital Alchemy
            </p>
          </div>

          {/* Lore Content */}
          <article className="prose prose-invert prose-lg max-w-none space-y-12">
            {/* Opening Challenge */}
            <section className="border-l-2 border-primary pl-6">
              <p className="text-2xl font-display leading-relaxed text-foreground/90 italic">
                "Does fire truly destroy? Or does it merely transform —
                releasing what was bound, so that something new may rise from
                the ashes?"
              </p>
            </section>

            {/* The Nature of Fire */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Sparkles className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  THE PARADOX OF FLAME
                </h2>
              </div>
              <p className="text-foreground/80 leading-relaxed">
                Consider the seed that must crack open to grow. The caterpillar
                that dissolves entirely before becoming a butterfly. The star
                that must explode to scatter the elements of life across the
                cosmos. Destruction and creation are not opposites — they are
                the same force, viewed from different angles.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                When you burn a Pitchfork, you are not destroying value. You are{" "}
                <em>transmuting</em> it. The token ceases to exist in its old
                form, yes. But its essence — the conviction, the commitment, the
                proof of participation — these are not lost. They are{" "}
                <span className="text-primary font-bold">concentrated</span>.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                This is the secret the alchemists sought: not the transformation
                of lead into gold, but the transformation of the <em>self</em>{" "}
                through sacrifice. You cannot create something from nothing. But
                you can create something <em>new</em> from something you are
                willing to release.
              </p>
            </section>

            {/* The Creed */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Anchor className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  THE CREED
                </h2>
              </div>
              <p className="text-foreground/80 leading-relaxed">
                In the waters where centralized powers patrol the shores, we
                sail under a different flag. The Pitchfork was never just a
                token — it was a signal fire. A mark of the dissenters, the
                builders, the ones who refused to kneel before algorithmic
                overlords and institutional gatekeepers.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                Now, we call upon you to prove your allegiance. Not with words.
                Not with tweets. With{" "}
                <span className="text-primary font-bold">fire</span>.
              </p>
            </section>

            {/* The Ritual */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Flame className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  THE RITUAL
                </h2>
              </div>
              <p className="text-foreground/80 leading-relaxed">
                Three chains. Three burns. One fate.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                The Pitchfork exists across the fractured landscape of Web3 —
                scattered across Neo N3, Neo X, and Ethereum like pieces of a
                shattered compass. To claim your FATE, you must gather these
                fragments and cast them into the flames.
              </p>
              <div className="bg-card/50 border border-white/10 rounded-lg p-6 my-6">
                <ul className="space-y-3 text-foreground/80">
                  <li className="flex items-start gap-3">
                    <span className="text-green-400 font-mono">01.</span>
                    <span>
                      Burn PFORK on{" "}
                      <strong className="text-green-400">Neo N3</strong> — the
                      origin chain, where the rebellion began
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-green-500 font-mono">02.</span>
                    <span>
                      Burn PFORK on{" "}
                      <strong className="text-green-500">Neo X</strong> — the
                      bridge between worlds
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-purple-400 font-mono">03.</span>
                    <span>
                      Burn PFORK on{" "}
                      <strong className="text-purple-400">Ethereum</strong> —
                      the empire we infiltrate
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-yellow-400 font-mono">04.</span>
                    <span>
                      Pay the toll of{" "}
                      <strong className="text-yellow-400">1 GAS</strong> —
                      tribute to the treasury
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-white font-mono">05.</span>
                    <span>
                      Receive <strong className="text-white">FATE</strong> —
                      your proof of passage
                    </span>
                  </li>
                </ul>
              </div>
              <p className="text-foreground/60 text-sm leading-relaxed">
                The burn is final. Once committed to the flames, your tokens
                cannot return. This irreversibility is not a flaw — it is the
                point. True transformation requires letting go completely. If
                you could take it back, it would not be sacrifice.
              </p>
            </section>

            {/* Tokenomics */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Swords className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  THE ECONOMICS OF TRANSMUTATION
                </h2>
              </div>

              <p className="text-foreground/80 leading-relaxed">
                Every ritual transmutes Pitchforks forever. This is not
                destruction — this is <em>concentration</em>.
              </p>

              <div className="grid md:grid-cols-3 gap-4 my-6">
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4 text-center">
                  <p
                    className="text-3xl font-display font-black text-green-400"
                    data-testid="text-n3-supply"
                  >
                    9M
                  </p>
                  <p className="text-sm text-green-400/80 font-mono">
                    PFORK on N3
                  </p>
                </div>
                <div className="bg-green-600/10 border border-green-600/30 rounded-lg p-4 text-center">
                  <p
                    className="text-3xl font-display font-black text-green-500"
                    data-testid="text-neox-supply"
                  >
                    10M
                  </p>
                  <p className="text-sm text-green-500/80 font-mono">
                    PFORK on Neo X
                  </p>
                </div>
                <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-4 text-center">
                  <p
                    className="text-3xl font-display font-black text-purple-400"
                    data-testid="text-eth-supply"
                  >
                    9B
                  </p>
                  <p className="text-sm text-purple-400/80 font-mono">
                    PFORK on Ethereum
                  </p>
                </div>
              </div>

              <p className="text-foreground/80 leading-relaxed">
                The mathematics are brutal and beautiful:{" "}
                <strong className="text-primary">
                  N3's 9 million supply is the hard cap
                </strong>
                . Even if every Ethereum Pitchfork holder wanted in, the number
                of possible rituals is finite. Many tokens are already beyond
                reach — locked in NFTs on GhostMarket, sacrificed to testing,
                scattered to the winds of early distribution.
              </p>

              <p className="text-foreground/80 leading-relaxed">
                <strong className="text-white">
                  FATE has no maximum supply
                </strong>{" "}
                — it is minted upon completion of each ritual. Its scarcity is
                enforced not by arbitrary limits, but by the finite nature of
                the Pitchforks that must be sacrificed to summon it.
              </p>
            </section>

            {/* The Future */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Anchor className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  CHARTING NEW WATERS
                </h2>
              </div>
              <p className="text-foreground/80 leading-relaxed">
                The 9 billion Pitchforks on Ethereum are not a mistake — they
                are a <em>frontier</em>. As the ecosystem expands to Layer 2s
                like Base, Arbitrum, and beyond, the ritual will follow. New
                burns. New chains. Same fire.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                Need Neo X tokens to begin your journey? The faucet awaits at{" "}
                <a
                  href="https://protocol.pitchforks.social"
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                  data-testid="link-faucet"
                >
                  protocol.pitchforks.social
                </a>
              </p>
            </section>

            {/* FATE Utility */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <Skull className="w-6 h-6 text-primary" />
                <h2 className="text-3xl font-display font-bold text-primary m-0">
                  AMOR FATI
                </h2>
              </div>
              <p className="text-foreground/80 leading-relaxed">
                "Love of fate" — the ancient philosophy that embraces all of
                life, the joy and the suffering, as necessary parts of the
                whole. FATE is not merely a token. It is proof that you
                understood the paradox: that to gain, you must first be willing
                to lose.
              </p>
              <p className="text-foreground/80 leading-relaxed">
                Within the{" "}
                <a
                  href="https://spacechild.love"
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                  data-testid="link-spacechild"
                >
                  spacechild.love
                </a>{" "}
                platform, FATE serves as the passport — a key to experiences
                reserved only for those who proved their conviction through
                fire.
              </p>
            </section>

            {/* Closing */}
            <section className="border-t border-white/10 pt-12 mt-12">
              <p className="text-2xl font-display leading-relaxed text-center text-foreground/90 italic">
                "The flame does not ask what it consumes. It only knows
                transformation. What rises from your ashes is up to you."
              </p>
              <p className="text-center text-primary font-mono mt-6">
                — The Captain
              </p>
            </section>
          </article>

          {/* CTA */}
          <div className="text-center mt-16">
            <Link href="/mint">
              <Button
                size="lg"
                className="h-14 px-8 text-lg bg-primary hover:bg-green-400 text-black font-bold"
                data-testid="button-begin-ritual"
              >
                <Flame className="mr-2" />
                Begin The Ritual
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
