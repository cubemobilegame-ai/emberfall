import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:in_app_review/in_app_review.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

const kBackground = Color(0xFF050205);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // the game is played in landscape on every device
  SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  // full screen: hide the status and navigation bars (they reappear with a swipe)
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: kBackground,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );
  runApp(const EmberfallApp());
}

class EmberfallApp extends StatelessWidget {
  const EmberfallApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      title: 'Emberfall',
      debugShowCheckedModeBanner: false,
      home: GameScreen(),
    );
  }
}

/// Reklamy: zgoda RODO (UMP), baner na dole w trakcie gry, pełnoekranowa co 3 poziomy
/// (o tym decyduje gra) i reklama z nagrodą (podpowiedź, odblokowanie świata).
class Ads {
  String bannerId = '';
  String interstitialId = '';
  String rewardedId = '';
  bool ready = false;
  InterstitialAd? _interstitial;
  RewardedAd? _rewarded;
  InterstitialAd? _shownInterstitial;
  RewardedAd? _shownRewarded;
  Timer? _interstitialRetry;
  Timer? _rewardedRetry;
  bool _interstitialLoading = false;
  bool _rewardedLoading = false;
  bool _disposed = false;
  int _generation = 0;
  Future<void>? _sdkInit;

  Future<void> _initializeSdk() =>
      _sdkInit ??= MobileAds.instance.initialize().then<void>((_) {});
  bool test =
      false; // reklamy testowe Google (włącza się 7 stuknięciami w napis w menu)
  static const _testInterstitial = 'ca-app-pub-3940256099942544/1033173712';
  static const _testRewarded = 'ca-app-pub-3940256099942544/5224354917';
  String get _intId => test ? _testInterstitial : interstitialId;
  String get _rewId => test ? _testRewarded : rewardedId;

  /// Przełącza reklamy testowe – do sprawdzenia, czy reklamy działają, zanim AdMob zatwierdzi aplikację.
  Future<void> setTest(bool on) async {
    if (_disposed || test == on) return;
    test = on;
    _generation++;
    _interstitialRetry?.cancel();
    _rewardedRetry?.cancel();
    _interstitialLoading = false;
    _rewardedLoading = false;
    _interstitial?.dispose();
    _interstitial = null;
    _rewarded?.dispose();
    _rewarded = null;
    if (!ready && on) {
      await _initializeSdk();
      if (_disposed) return;
      ready = true;
    }
    loadInterstitial();
    loadRewarded();
  }

  Future<void> init() async {
    final cfg = jsonDecode(await rootBundle.loadString('config/reklamy.json'));
    if (_disposed) return;
    bannerId = cfg['baner'] as String;
    interstitialId = cfg['pelnoekranowa'] as String;
    rewardedId = cfg['nagroda'] as String;

    // Zgoda na reklamy (wymagana w UE). Formularz pokazuje się tylko, gdy jest potrzebny.
    final done = Completer<void>();
    ConsentInformation.instance.requestConsentInfoUpdate(
      ConsentRequestParameters(),
      () {
        ConsentForm.loadAndShowConsentFormIfRequired((FormError? error) {
          if (!done.isCompleted) done.complete();
        });
      },
      (FormError error) {
        if (!done.isCompleted) done.complete();
      },
    );
    await done.future;
    if (_disposed) return;

    if (await ConsentInformation.instance.canRequestAds()) {
      await _initializeSdk();
      if (_disposed) return;
      ready = true;
      loadInterstitial();
      loadRewarded();
    }
  }

  void loadInterstitial() {
    if (_disposed ||
        !ready ||
        _interstitialLoading ||
        _interstitial != null ||
        _shownInterstitial != null) return;
    _interstitialRetry?.cancel();
    _interstitialLoading = true;
    final generation = _generation;
    InterstitialAd.load(
      adUnitId: _intId,
      request: const AdRequest(),
      adLoadCallback: InterstitialAdLoadCallback(
        onAdLoaded: (ad) {
          if (_disposed || generation != _generation) {
            ad.dispose();
            return;
          }
          _interstitialLoading = false;
          _interstitial = ad;
        },
        onAdFailedToLoad: (error) {
          if (_disposed || generation != _generation) return;
          _interstitialLoading = false;
          _interstitial = null;
          debugPrint(
            'Interstitial nie załadowana: ${error.code} ${error.message}',
          );
          _interstitialRetry = Timer(
            const Duration(seconds: 30),
            loadInterstitial,
          );
        },
      ),
    );
  }

  void loadRewarded() {
    if (_disposed ||
        !ready ||
        _rewardedLoading ||
        _rewarded != null ||
        _shownRewarded != null) return;
    _rewardedRetry?.cancel();
    _rewardedLoading = true;
    final generation = _generation;
    RewardedAd.load(
      adUnitId: _rewId,
      request: const AdRequest(),
      rewardedAdLoadCallback: RewardedAdLoadCallback(
        onAdLoaded: (ad) {
          if (_disposed || generation != _generation) {
            ad.dispose();
            return;
          }
          _rewardedLoading = false;
          _rewarded = ad;
        },
        onAdFailedToLoad: (error) {
          if (_disposed || generation != _generation) return;
          _rewardedLoading = false;
          _rewarded = null;
          debugPrint('Rewarded nie załadowana: ${error.code} ${error.message}');
          _rewardedRetry = Timer(const Duration(seconds: 30), loadRewarded);
        },
      ),
    );
  }

  /// Reklama z nagrodą. [onDone] dostaje true, gdy gracz obejrzał ją do końca.
  void showRewarded(void Function(bool earned) onDone) {
    if (_disposed) return;
    final ad = _rewarded;
    if (ad == null) {
      onDone(false);
      loadRewarded();
      return;
    }
    _rewarded = null;
    _shownRewarded = ad;
    var earned = false;
    ad.fullScreenContentCallback = FullScreenContentCallback(
      onAdDismissedFullScreenContent: (ad) {
        _shownRewarded = null;
        if (_disposed) return;
        ad.dispose();
        onDone(earned);
        loadRewarded();
      },
      onAdFailedToShowFullScreenContent: (ad, error) {
        _shownRewarded = null;
        if (_disposed) return;
        ad.dispose();
        onDone(false);
        loadRewarded();
      },
    );
    ad.show(onUserEarnedReward: (ad, reward) => earned = true);
  }

  /// Reklama pełnoekranowa. [onDone] wywołuje się zawsze – także gdy reklamy nie ma.
  void showInterstitial(VoidCallback onDone) {
    if (_disposed) return;
    final ad = _interstitial;
    if (ad == null) {
      onDone();
      loadInterstitial();
      return;
    }
    _interstitial = null;
    _shownInterstitial = ad;
    ad.fullScreenContentCallback = FullScreenContentCallback(
      onAdDismissedFullScreenContent: (ad) {
        _shownInterstitial = null;
        if (_disposed) return;
        ad.dispose();
        onDone();
        loadInterstitial();
      },
      onAdFailedToShowFullScreenContent: (ad, error) {
        _shownInterstitial = null;
        if (_disposed) return;
        ad.dispose();
        onDone();
        loadInterstitial();
      },
    );
    ad.show();
  }

  void dispose() {
    if (_disposed) return;
    _disposed = true;
    ready = false;
    _generation++;
    _interstitialRetry?.cancel();
    _rewardedRetry?.cancel();
    _interstitial?.dispose();
    _rewarded?.dispose();
    _shownInterstitial?.dispose();
    _shownRewarded?.dispose();
    _interstitial = null;
    _rewarded = null;
    _shownInterstitial = null;
    _shownRewarded = null;
  }
}

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> with WidgetsBindingObserver {
  final Ads _ads = Ads();
  late final WebViewController _web;
  BannerAd? _banner;
  bool _bannerLoaded = false;
  bool _showBanner = false; // gra prosi o baner (menu i rozgrywka)
  bool _pageReady = false;
  bool _adShowing = false;

  /// Gra wypełnia cały ekran (także pod wycięciem aparatu). Przekazujemy jej marginesy
  /// bezpieczeństwa i wysokość banera, żeby przyciski nie chowały się pod nimi.
  void _sendLayout() {
    if (!_pageReady || !mounted) return;
    final pad = MediaQuery.of(context).viewPadding;
    final banner = _banner;
    final bh = (banner != null && _bannerLoaded && _showBanner)
        ? banner.size.height.toDouble()
        : 0.0;
    _js(
      'window.EmberfallAds && EmberfallAds.setInsets(${pad.top}, ${pad.bottom}, ${pad.left}, ${pad.right}); '
      'window.EmberfallAds && EmberfallAds.setBannerHeight($bh);',
    );
  }

  @override
  void didChangeMetrics() {
    Future.delayed(const Duration(milliseconds: 300), _sendLayout);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);

    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.black)
      ..addJavaScriptChannel(
        'AdBridge',
        onMessageReceived: (m) => _onMessage(m.message),
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) {
            _pageReady = true;
            _sendLayout();
          },
          onNavigationRequest: (request) {
            final uri = Uri.parse(request.url);
            if (uri.scheme == 'file' ||
                uri.scheme == 'about' ||
                uri.scheme == 'data') {
              return NavigationDecision.navigate;
            }
            launchUrl(uri, mode: LaunchMode.externalApplication);
            return NavigationDecision.prevent;
          },
        ),
      );

    final platform = _web.platform;
    if (platform is AndroidWebViewController) {
      // intro CUBE MOBILE GAMES (wideo) musi ruszyć bez dotknięcia ekranu
      platform.setMediaPlaybackRequiresUserGesture(false);
    }
    _web.loadFlutterAsset('assets/web/index.html');

    // bez dolnego banera (przeszkadzał w grze) – tylko reklamy pełnoekranowe i za nagrodę
    _ads.init().catchError((Object error) {
      debugPrint('Inicjalizacja reklam: $error');
    });
  }

  PlatformWebViewWidgetCreationParams _webParams() {
    var params = PlatformWebViewWidgetCreationParams(controller: _web.platform);
    if (_web.platform is AndroidWebViewController) {
      params = AndroidWebViewWidgetCreationParams
          .fromPlatformWebViewWidgetCreationParams(
        params,
        displayWithHybridComposition: true,
      );
    }
    return params;
  }

  void _js(String code) {
    if (!mounted) return;
    _web.runJavaScript(code).catchError((Object error) {
      debugPrint('WebView JavaScript: $error');
    });
  }

  Future<void> _showAd(int id, bool rewarded) async {
    if (_adShowing) {
      _js('window.EmberfallAds && EmberfallAds.result($id, false);');
      return;
    }
    _adShowing = true;
    var completed = false;
    void finish(bool earned) {
      if (completed) return;
      completed = true;
      _adShowing = false;
      _js(
        "window.appResume && window.appResume('ad'); window.EmberfallAds && EmberfallAds.result($id, $earned);",
      );
    }

    try {
      // Wait until the game's pause is installed before showing a native overlay.
      await _web.runJavaScript("window.appPause && window.appPause('ad');");
      if (!mounted) return;
      if (rewarded) {
        _ads.showRewarded(finish);
      } else {
        _ads.showInterstitial(() => finish(true));
      }
    } catch (error) {
      debugPrint('Reklama: $error');
      finish(false);
    }
  }

  void _onMessage(String raw) {
    if (!mounted) return;
    final Map<String, dynamic> msg;
    try {
      msg = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    final id = msg['id'];
    switch (msg['type']) {
      case 'banner_show':
        setState(() => _showBanner = true);
        _sendLayout();
        break;
      case 'banner_hide':
        setState(() => _showBanner = false);
        _sendLayout();
        break;
      case 'interstitial':
        if (id is int && id > 0) _showAd(id, false);
        break;
      case 'rewarded':
        if (id is int && id > 0) _showAd(id, true);
        break;
      case 'test_ads':
        _ads.setTest(msg['on'] == true);
        break;
      case 'rate':
        // gracz kliknął „Oceń” – otwieramy stronę EMBERFALL w Sklepie Play
        InAppReview.instance.openStoreListing();
        break;
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden) {
      _js('window.appPause && window.appPause()');
    } else if (state == AppLifecycleState.resumed) {
      _js('window.appResume && window.appResume()');
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _banner?.dispose();
    _ads.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final banner = _banner;
    final pad = MediaQuery.of(context).viewPadding;
    return Scaffold(
      backgroundColor: kBackground,
      resizeToAvoidBottomInset: false,
      body: Stack(
        children: [
          // gra na całym ekranie – bez czarnych pasów u góry i u dołu
          // Hybrid Composition: WebView jest rysowany natywnie (bez kopiowania każdej klatki
          // przez SurfaceTexture), co przy ciężkiej grze na canvasie daje płynniejszy obraz.
          Positioned.fill(
            child: WebViewWidget.fromPlatformCreationParams(
              params: _webParams(),
            ),
          ),
          if (banner != null && _bannerLoaded)
            Positioned(
              left: 0,
              right: 0,
              bottom: pad.bottom,
              child: Offstage(
                offstage: !_showBanner,
                child: SizedBox(
                  height: banner.size.height.toDouble(),
                  child: Center(
                    child: SizedBox(
                      width: banner.size.width.toDouble(),
                      height: banner.size.height.toDouble(),
                      child: AdWidget(ad: banner),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
