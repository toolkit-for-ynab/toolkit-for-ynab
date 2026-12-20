jest.useFakeTimers();
jest.mock('toolkit/extension/utils/ynab');
jest.mock('toolkit/extension/listeners/observeListener');
jest.mock('toolkit/extension/listeners/routeChangeListener');
import { YNABToolkit } from './ynab-toolkit';
import { features } from 'toolkit/extension/features';
import { Feature } from 'toolkit/extension/features/feature';
import { ToolkitReports } from 'toolkit/extension/features/toolkit-reports';
import { allToolkitSettings } from 'toolkit/core/settings';
import { isYNABReady } from 'toolkit/extension/utils/ynab';
import { readyYNAB, unreadyYNAB } from 'toolkit/test/setup';
import {
  OutboundMessageType,
  InboundMessageType,
  BootstrapMessage,
  TOOLKIT_MESSAGE_CHANNEL,
} from 'toolkit/core/messages';
import type { YNABToolkitObject } from 'toolkit/types/toolkit';

const mockIsYNABReady = isYNABReady as jest.Mock;

const setup = (setupOptions = {}) => {
  const options = {
    initialize: true,
    sendBootstrap: false,
    ...setupOptions,
  };

  let messageCallback: EventListener;
  const addEventListenerSpy = jest
    .spyOn(window, 'addEventListener')
    .mockImplementation((type: string, callback: any) => {
      if (type === 'message') {
        messageCallback = callback;
      }
    });

  const postMessageSpy = jest.spyOn(window, 'postMessage');
  const callMessageListener = (eventOverrides: Partial<MessageEvent> = {}) => {
    const defaultEvent = {
      source: window,
      origin: window.location.origin,
      data: bootstrapData,
    } as unknown as MessageEvent;

    messageCallback({ ...defaultEvent, ...eventOverrides } as unknown as MessageEvent);
  };

  const ynabToolkit = new YNABToolkit();
  if (options.initialize) {
    ynabToolkit.initializeToolkit();
  }

  const bootstrapData: BootstrapMessage['data'] = {
    channel: TOOLKIT_MESSAGE_CHANNEL,
    type: InboundMessageType.Bootstrap,
    ynabToolKit: {
      assets: {
        logo: 'logoURL',
      },
      environment: 'test' as YNABToolkitObject['environment'],
      extensionId: 'extensionId',
      name: 'extension',
      version: 'extensionVersion',
      options: {} as any,
    },
  };

  allToolkitSettings.forEach((setting) => {
    bootstrapData.ynabToolKit.options[setting.name] = false;
  });

  if (options.sendBootstrap) {
    callMessageListener();
  }

  return {
    addEventListenerSpy,
    callMessageListener,
    postMessageSpy,
    bootstrapData,
    ynabToolkit,
  };
};

describe('YNABToolkit', () => {
  beforeEach(() => {
    unreadyYNAB();
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  describe('.initializeToolkit()', () => {
    it('should attach a message listener to the window', () => {
      const { addEventListenerSpy, ynabToolkit } = setup({ initialize: false });
      ynabToolkit.initializeToolkit();
      expect(addEventListenerSpy).toHaveBeenCalledWith('message', expect.any(Function));
    });

    it('should postMessage the toolkit loaded message', () => {
      const { postMessageSpy, ynabToolkit } = setup({ initialize: false });
      ynabToolkit.initializeToolkit();
      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          channel: TOOLKIT_MESSAGE_CHANNEL,
          type: OutboundMessageType.ToolkitLoaded,
        },
        window.location.origin,
      );
    });
  });

  describe('once the InboundMessageType.Bootstrap message is received', () => {
    it('should create the ynabToolKit global object', () => {
      const { bootstrapData } = setup({ sendBootstrap: true });
      expect(window.ynabToolKit).toMatchObject(bootstrapData.ynabToolKit);
    });

    it('should poll for YNAB to be ready', () => {
      mockIsYNABReady.mockReturnValueOnce(false);

      const { bootstrapData } = setup({ sendBootstrap: true });

      // first poll attempt
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toBeUndefined();

      // second poll attempt
      mockIsYNABReady.mockReturnValueOnce(false);
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toBeUndefined();

      // third poll attempt
      readyYNAB({ ynabToolKit: bootstrapData.ynabToolKit });
      mockIsYNABReady.mockReturnValueOnce(true);
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toEqual(expect.any(Function));
    });

    describe('once YNAB is ready', () => {
      it('should set invokeFeature on the global ynabToolKit object', () => {
        readyYNAB();
        mockIsYNABReady.mockReturnValueOnce(true);
        setup({ sendBootstrap: true });
        expect(window.ynabToolKit.invokeFeature).toEqual(expect.any(Function));
      });

      it('should apply the globalCSS to the HEAD', () => {
        readyYNAB();
        mockIsYNABReady.mockReturnValueOnce(true);
        setup({ sendBootstrap: true });
        expect($('head #tk-global-styles').length).toEqual(1);
      });

      describe('when a feature throws', () => {
        let consoleSpy: jest.SpyInstance;
        let methodSpy: jest.SpyInstance | undefined;

        beforeEach(() => {
          consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
          readyYNAB();
          mockIsYNABReady.mockReturnValueOnce(true);
        });

        afterEach(() => {
          methodSpy?.mockRestore();
          consoleSpy.mockRestore();
        });

        it('should still start if it was thrown by the constructor', () => {
          class BrokenFeature extends Feature {
            constructor() {
              super();
              throw new Error('broken constructor');
            }
          }

          features.unshift(BrokenFeature as any);
          try {
            setup({ sendBootstrap: true });
          } finally {
            features.shift();
          }

          expect(window.ynabToolKit.invokeFeature).toEqual(expect.any(Function));
          expect(consoleSpy.mock.calls[0][0]).toContain('broken constructor');
        });

        it.each(['invoke', 'destroy'] as const)(
          'should contain it if it was thrown by %s when a setting changes',
          (method) => {
            methodSpy = jest.spyOn(ToolkitReports.prototype, method).mockImplementation(() => {
              throw new Error(`broken ${method}`);
            });
            const { callMessageListener } = setup({ sendBootstrap: true });

            callMessageListener({
              data: {
                channel: TOOLKIT_MESSAGE_CHANNEL,
                type: InboundMessageType.SettingChanged,
                setting: { name: 'ToolkitReports', value: method === 'invoke' },
              },
            });

            expect(methodSpy).toHaveBeenCalled();
            expect(consoleSpy.mock.calls[0][0]).toContain(`broken ${method}`);
          },
        );
      });
    });
  });

  describe('message validation', () => {
    it('ignores messages sent without the toolkit channel token', () => {
      const { callMessageListener, bootstrapData } = setup();
      callMessageListener({ data: { ...bootstrapData, channel: 'invalid-channel' } as any });

      expect(window.ynabToolKit).toBeUndefined();
    });

    it('ignores messages from other origins', () => {
      const { callMessageListener } = setup();
      callMessageListener({ origin: 'https://example.com' } as any);
      expect(window.ynabToolKit).toBeUndefined();
    });
  });
});
