#[derive(Debug, Clone, Copy)]
pub struct DosboxEmbeddedProfile {
    pub key: &'static str,
    pub name: &'static str,
    pub ini: &'static str,
}

pub const DOSBOX_IPX_PROFILES: &[DosboxEmbeddedProfile] = &[
    DosboxEmbeddedProfile {
        key: "abuse",
        name: "Abuse",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=abuse
C1=abuse.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "adcop",
        name: "A.D. Cop",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\adcop\adcop.bin
CD_C=adcop
C1=ipxplay.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "alientrilogy",
        name: "Alien Trilogy",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\alien\alien.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=alien
C1=trilogy.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "armoredfist2",
        name: "Armored Fist 2",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=af2
C1=af2.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "assaultrigs",
        name: "Assault Rigs",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=assault
C1=start.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "baldies",
        name: "Baldies",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=baldies
C1=baldnet.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "bedlam2",
        name: "Bedlam 2: Absolute Bedlam",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\bedlam2\bedlam2.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=bedlam2
C1=bedlam.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "bigredracing",
        name: "Big Red Racing",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\brr\brr.cue
CD_C=brr
C1=racing.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "blood",
        name: "Blood",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\Games\blood\blood.conf
MOUNT_C=D:\DosBox\GAMES

ISO=D:\DosBox\GAMES\blood\blood.bin
CD_C=blood
C1=setup.exe

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "blood_cp",
        name: "Blood - Cryptic Passage",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\Games\blood\blood.conf
MOUNT_C=D:\DosBox\GAMES

ISO=D:\DosBox\GAMES\blood\blood.bin
CD_C=blood
C1=BMOUSE.EXE LAUNCH CPMULTI.exe

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "carma",
        name: "Carmageddon",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\carma\carma.conf
MOUNT_C=D:\DosBox\GAMES

ISO=D:\DosBox\GAMES\carma\maxpack.bin
CD_C=carma
C1=3DFX.exe

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1"###,
    },
    DosboxEmbeddedProfile {
        key: "chasm",
        name: "Chasm: The Rift",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\chasm\chasm.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\chasm\chasm.bin
CD_C=chasm
C1=chasm.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "comanche3",
        name: "Comanche 3",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=c3
C1=c3.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "conquestnewworld",
        name: "Conquest of the New World",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=cotnw
C1=conquest.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "constructor",
        name: "Constructor",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\CN\Cons.iso
CD_C=CN
C1=Game.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "deathrally",
        name: "Death Rally",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=DR
C1=rally.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "descent1",
        name: "Descent",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=desc1
C1=descent.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "descent2",
        name: "Descent II",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=desc2
C1=descent2.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "doom1",
        name: "Doom",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=doom
C1=novert.com
C2=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "doom2",
        name: "Doom II",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=doom2
C1=novert.com
C2=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "duke3d",
        name: "Duke Nukem 3D",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=duke3d
C1=BMOUSE.EXE LAUNCH setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "eradicator",
        name: "Eradicator",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=eradicat
C1=erad.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "extremeassault",
        name: "Extreme Assault",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\exa\exa.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\exa\Extreme_Assault.cue
CD_C=exa
C1=3dfx.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "fatalracing",
        name: "Fatal Racing (Whiplash)",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\fatal\fatal.bin
CD_C=fatal
C1=fatal.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "fifa97",
        name: "FIFA 97",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\fifa97\fifa.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\fifa97\FIFAPCCD.img
CD_C=fifa97
C1=fifados.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "gta",
        name: "Grand Theft Auto",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\GTA\gta.conf
MOUNT_C=D:\DosBox\GAMES\Gta
CD_C=gtados
C1=gtafx.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "gtal61",
        name: "Grand Theft Auto - London 1961",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\GTA\gta.conf
MOUNT_C=D:\DosBox\GAMES

CD_C=Gta
C1=london61.bat

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1"###,
    },
    DosboxEmbeddedProfile {
        key: "gtal69",
        name: "Grand Theft Auto - London 1969",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\GTA\gta.conf
MOUNT_C=D:\DosBox\GAMES

CD_C=Gta
C1=london.bat

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1

"###,
    },
    DosboxEmbeddedProfile {
        key: "heretic",
        name: "Heretic",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=heretic
C1=ravmouse.exe -exec dm.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "hexen",
        name: "Hexen",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\hexen\hexen.bin
CD_C=hexen
C1=ravmouse.exe -exec dm.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "hexen_deathkings",
        name: "Hexen: Deathkings of the Dark Citadel",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=hexendk
C1=ravmouse.exe -exec dm.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "jagged_deadly",
        name: "Jagged Alliance: Deadly Games",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=jadg
C1=dg.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "kknd",
        name: "KKND: Kill, Krush and Destroy",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\KKND\kknd.bin
CD_C=kknd
C1=kknd.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "lastrites",
        name: "Last Rites",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=lastrite
C1=lastrite.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "manofwar",
        name: "Man of War",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=mow
C1=mow.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "massdestruction",
        name: "Mass Destruction",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=massdest
C1=massd.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "mc1",
        name: "Magic Carpet",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\mc1\mc1.conf
MOUNT_C=D:\DosBox\GAMES

CD_C=mc1
C1=netbios.exe
C2=carpet.exe -network

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "mc2",
        name: "Magic Carpet 2: The Netherworlds",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES

CD_C=mc2
C1=netbios.exe
C2=NETHERW.exe

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "mk3",
        name: "Mortal Kombat 3",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\mortal3\mortal3.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=mortal3
C1=mk3.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "nam",
        name: "NAM",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\nam\nam.iso
CD_C=nam
C1=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "nascar2",
        name: "NASCAR Racing 2",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\nascar2\Nascar Racing 2.iso
CD_C=nascar2
C1=n2.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "nbalive97",
        name: "NBA Live 97",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\nba97\nba.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\nba97\nba97.iso
CD_C=nba97
C1=nba.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "nhl97",
        name: "NHL Hockey 97",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\nhl97\nhl.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\nhl97\nhl97.iso
CD_C=nhl97
C1=hockey.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "omf2097",
        name: "One Must Fall: 2097",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\omf\omf.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=omf
C1=omf.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "powerslave",
        name: "Powerslave",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\ps\ps.cue
CD_C=ps
C1=setup.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "prostgp98",
        name: "Prost Grand Prix 98",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\prost\prost.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=prost
C1=PGP.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "qracrally",
        name: "Network Q RAC Rally Championship",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\rallyc\rally.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\rallyc\Rally.img
CD_C=rallyc
C1=rally.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "racemania",
        name: "Race Mania",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=rm
C1=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "redneck",
        name: "Redneck Rampage",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\rr\rr.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=rr
C1=BMOUSE.EXE LAUNCH setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "redneck_ridesagain",
        name: "Redneck Rampage Rides Again",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\rrra\rr.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=rrra
C1=BMOUSE.EXE LAUNCH setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "redneck_route66",
        name: "Redneck Rampage: Suckin' Grits on Route 66",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\rrgr66\rr.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=rrgr66
C1=BMOUSE.EXE LAUNCH setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "riseotri",
        name: "Rise of the Triad",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=rott
C1=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "screamer1",
        name: "Screamer",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\screamer\screamer.cue
CD_C=screamer
C1=screamer.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "screamer2",
        name: "Screamer 2",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\s2\scream2.conf
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\s2\scream2.bin
CD_C=s2
C1=S2_3DFX.EXE
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "screamerrally",
        name: "Screamer Rally",
        ini: r###"DOSBOX_EXE=D:\DosBox\3DfX\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\sr\sr.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=sr
C1=strt3fx.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "spacejam",
        name: "Space Jam",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\SPACEJAM\sj.iso
CD_C=spacejam
C1=sj.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "strife",
        name: "Strife",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=strife
C1=ipxsetup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "striker96",
        name: "Striker 96",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\striker\striker_96.bin
CD_C=striker
C1=striker.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "sw",
        name: "Shadow Warrior",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=swarrior
C1=BMOUSE.EXE LAUNCH setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "syndicatewars",
        name: "Syndicate Wars",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\sw\sw.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=sw
C1=play.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "tekwar",
        name: "TekWar",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=tekwar
C1=novert.com
C2=tekwar.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1"###,
    },
    DosboxEmbeddedProfile {
        key: "terminatorskynet",
        name: "Terminator: SKYNET",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\skynet\skynet.img
CD_C=skynet
C1=skynet.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "themehospital",
        name: "Theme Hospital",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\th\hospital.iso
CD_C=th
C1=hospital.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "ttd",
        name: "Transport Tycoon Deluxe",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=ttd
C1=ttdx.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "tyrian2",
        name: "Tyrian 2",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=ty2
C1=tyrian.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "warinc",
        name: "War Inc.",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\warinc\warinc.bin
CD_C=warinc
C1=warinc.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "witchaven1",
        name: "Witchaven",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=whaven
C1=network.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "witchaven2",
        name: "Witchaven II: Blood Vengeance",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\wh2\wh2.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=wh2
C1=network.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "worldwiderally",
        name: "World Wide Rally",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DOSBox\Games\wwrally\wwrally.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=wwrally
C1=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "worms",
        name: "Worms",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\worms\worms.bin
CD_C=worms
C1=multi.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "worms_reinforcements",
        name: "Worms Reinforcements",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=wr
C1=SET NETINFO=1
C2=worms.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "ww2gi",
        name: "WW2 G.I.",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=ww2
C1=setup.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "xcar",
        name: "X-CAR: Experimental Racing",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=xcar
C1=xcar.exe
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "xs_ipx",
        name: "XS",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
CD_C=xs
C1=xs.com
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "z_ipx",
        name: "Z",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES
ISO=D:\DosBox\GAMES\Z\z.iso
CD_C=z
C1=z.bat
NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },

    DosboxEmbeddedProfile {
        key: "dd2",
        name: "Destruction Derby 2",
        ini: r###"DOSBOX_EXE=D:\DosBox\daum\dosbox.exe
DOSBOX_CONF=D:\DOSBox\Games\dd2\dd2_base.conf

BOOT_IMAGE_MODE=1
HDD1=D:\DosBox\GAMES\dd2\250.img
HDD1_SIZE=512,63,16,520
HDD2=D:\DosBox\GAMES\dd2\110.img
HDD2_SIZE=512,63,4,893
BOOT_CMD=boot -l c

NETWORK_MODE=ipx
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },

    // DOSBox host-authoritative screen-mirror netplay profiles.
    // These DO NOT use DOSBox IPX/NullModem, GNH P2P, or any relay backend.
    // The HOST runs the only DOSBox/game instance. JOIN runs only the matching
    // viewer/controller helper: UDP input on NETPLAY_INPUT_PORT and TCP video
    // on NETPLAY_INPUT_PORT+1, exactly like the working Games Web Lobby setup.
    DosboxEmbeddedProfile {
        key: "deluxe_ski_jump_2",
        name: "Deluxe Ski Jump 2.1",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\dsj\dsj.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=dsj
C1=dsj.bat
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55280
NETPLAY_MAX_PLAYERS=8
NETPLAY_GAME_DIR=dsj
NETPLAY_CONF_NAMES=dsj.conf
NETPLAY_LAUNCHER_CANDIDATES=GAME:dsj.bat|GAME:dsj.exe
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "fifa_international_soccer",
        name: "FIFA International Soccer",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\fifa\fifa.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=fifa
C1=fifa.bat
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55282
NETPLAY_MAX_PLAYERS=2
NETPLAY_GAME_DIR=fifa
NETPLAY_CONF_NAMES=fifa.conf
NETPLAY_LAUNCHER_CANDIDATES=GAMES:fifa.bat|GAME:fifa.bat|GAME:fifa.exe
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "international_tennis_open",
        name: "International Tennis Open",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\tennis\tennis.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=tennis
C1=tennis.bat
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55284
NETPLAY_MAX_PLAYERS=2
NETPLAY_GAME_DIR=tennis
NETPLAY_CONF_NAMES=tennis.conf
NETPLAY_LAUNCHER_CANDIDATES=GAME:tennis.bat|GAME:TENNIS.EXE
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "nba_jam_te",
        name: "NBA Jam Tournament Edition",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\nbajamte\nba.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=nbajamte
C1=nbajamte.bat
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55286
NETPLAY_MAX_PLAYERS=2
NETPLAY_GAME_DIR=nbajamte
NETPLAY_CONF_NAMES=nba.conf
NETPLAY_LAUNCHER_CANDIDATES=GAME:nbajamte.bat|GAME:JAM.COM
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "rise_of_robots",
        name: "Rise of the Robots",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\rise\rise.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=rise
C1=RISE.EXE
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55288
NETPLAY_MAX_PLAYERS=2
NETPLAY_GAME_DIR=rise
NETPLAY_CONF_NAMES=rise.conf
NETPLAY_LAUNCHER_CANDIDATES=GAME:RISE.EXE
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "super_off_road_ironman",
        name: "Ivan 'Ironman' Stewart's Super Off Road",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\GAMES\ironman\ironman.conf
MOUNT_C=D:\DosBox\GAMES
CD_C=ironman
C1=IRONMAN.BAT
NETWORK_MODE=screenmirror
NETPLAY_INPUT_PORT=55290
NETPLAY_MAX_PLAYERS=3
NETPLAY_GAME_DIR=ironman
NETPLAY_CONF_NAMES=ironman.conf
NETPLAY_LAUNCHER_CANDIDATES=GAME:IRONMAN.BAT|GAME:GAME.EXE
FULLSCREEN=0
NOCONSOLE=0
EXIT_ON_END=1
"###,
    },

    // DOSBox NullModem profiles. Profiles without NETWORK_MODE keep the
    // existing network_run.bat default of nullmodem.
    DosboxEmbeddedProfile {
        key: "nfsse",
        name: "Need for Speed SE",
        ini: r###"# Required
DOSBOX_EXE=D:\DosBox\dosbox.exe
DOSBOX_CONF=D:\DosBox\Games\nfsse\nfs.conf
MOUNT_C=D:\DosBox\GAMES

# Optional
ISO=D:\DosBox\GAMES\NFSSE\Need For Speed Special Edition.iso
CD_C=nfsse

# Commands inside DOSBox (C1..C20)
# Ker ti igro zažene NFSFIX.COM:
C1=nfsfix.com

# Window flags (optional)
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "whacky",
        name: "Wacky Wheels",
        ini: r###"# Required
DOSBOX_EXE=D:\DosBox\dosbox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES

# Optional
ISO=
CD_C=ww

C1=ww.exe

# Window flags (optional)
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "uw",
        name: "Unlimited Warrior",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\Games\uw\uw.conf
MOUNT_C=D:\DosBox\GAMES

ISO=D:\DosBox\GAMES\uw\uw.cue
CD_C=uw
C1=uw.bat

NETWORK_MODE=nullmodem
FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1"###,
    },
    DosboxEmbeddedProfile {
        key: "fifa96",
        name: "FIFA 96",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=D:\DosBox\Games\fifa96\fifa96.conf
MOUNT_C=D:\DosBox\GAMES

ISO=D:\DosBox\GAMES\fifa96\FIFAPCCD.iso
CD_C=fifa96
C1=fifa96.exe

FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
    DosboxEmbeddedProfile {
        key: "dd1",
        name: "Destruction Derby 1",
        ini: r###"DOSBOX_EXE=D:\DosBox\DOSBox.exe
DOSBOX_CONF=
MOUNT_C=D:\DosBox\GAMES

CD_C=derby
C1=setup.exe

FULLSCREEN=1
NOCONSOLE=1
EXIT_ON_END=1
"###,
    },
];
